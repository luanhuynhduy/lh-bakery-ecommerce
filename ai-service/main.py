import io
import json
import os
import re
from typing import Optional
from urllib.parse import quote_plus
import joblib
import numpy as np
import pandas as pd
from PIL import Image
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from features import (
    extract_deep_embedding,
    extract_hsv_histogram_and_colors,
    strip_accents,
    strip_accents_keep_ops,
    expand_text_for_search,
)

Image.MAX_IMAGE_PIXELS = 25_000_000
MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8 MB

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
CSV_PATH = os.path.join(DATA_DIR, "cakes_dataset.csv")
EMB_PATH = os.path.join(DATA_DIR, "image_embeddings.npy")
COLOR_HIST_PATH = os.path.join(DATA_DIR, "color_histograms.npy")
MOD_MODEL_PATH = os.path.join(DATA_DIR, "comment_moderator.joblib")
MOD_LEXICON_PATH = os.path.join(DATA_DIR, "moderation_lexicon.json")
FORECAST_MODEL_PATH = os.path.join(DATA_DIR, "demand_forecaster.joblib")

app = FastAPI(title="LH Bakery Multimodal AI Recommender")

_raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
_allowed_origins = [o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()] or ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

df_cakes = None
image_embeddings = None
color_histograms = None

# Dữ liệu văn bản chuẩn hóa không dấu + mở rộng đồng nghĩa
norm_names = []
norm_flavors = []
norm_colors = []
norm_sizes = []

vec_name_char = None
mat_name_char = None
vec_name_word = None
mat_name_word = None
vec_flavor = None
mat_flavor = None

mod_pipeline = None
mod_lexicon = {"vn": [], "en": []}
forecast_artifact = None


def load_artifacts():
    global df_cakes, image_embeddings, color_histograms
    global norm_names, norm_flavors, norm_colors, norm_sizes
    global vec_name_char, mat_name_char, vec_name_word, mat_name_word, vec_flavor, mat_flavor
    global mod_pipeline, mod_lexicon, forecast_artifact

    if os.path.exists(FORECAST_MODEL_PATH):
        try:
            forecast_artifact = joblib.load(FORECAST_MODEL_PATH)
            print(
                f"AI Forecaster đã nạp mô hình dự báo xu hướng ({forecast_artifact.get('metrics', {}).get('modelName', 'Ensemble')}, R2={forecast_artifact.get('metrics', {}).get('r2')})."
            )
        except Exception as e:
            print(f"[Cảnh báo] Không nạp được demand_forecaster.joblib: {e}")

    if os.path.exists(MOD_MODEL_PATH):
        try:
            mod_pipeline = joblib.load(MOD_MODEL_PATH)
            if os.path.exists(MOD_LEXICON_PATH):
                with open(MOD_LEXICON_PATH, "r", encoding="utf-8") as f:
                    mod_lexicon = json.load(f)
            print(
                f"AI Moderator đã nạp mô hình lọc bình luận (VN: {len(mod_lexicon.get('vn', []))}, EN: {len(mod_lexicon.get('en', []))} từ khóa)."
            )
        except Exception as e:
            print(f"[Cảnh báo] Không nạp được comment_moderator.joblib: {e}")

    if not os.path.exists(CSV_PATH) or not os.path.exists(EMB_PATH) or not os.path.exists(COLOR_HIST_PATH):
        print("CẢNH BÁO: Chưa có dữ liệu train mới. Hãy chạy `python build_dataset.py`!")
        return

    df_cakes = pd.read_csv(CSV_PATH).fillna("")
    image_embeddings = np.load(EMB_PATH)
    color_histograms = np.load(COLOR_HIST_PATH)

    norm_names = [
        expand_text_for_search(f"{row['name']} {row['categoryLabel']} {row['flavor']}")
        for _, row in df_cakes.iterrows()
    ]
    norm_flavors = [
        expand_text_for_search(f"{row['flavor']} {row['name']} {row['categoryLabel']}")
        for _, row in df_cakes.iterrows()
    ]
    norm_colors = [strip_accents(row["color"]) for _, row in df_cakes.iterrows()]
    norm_sizes = [strip_accents(row["size"]) for _, row in df_cakes.iterrows()]

    vec_name_char = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
    mat_name_char = vec_name_char.fit_transform(norm_names)

    vec_name_word = TfidfVectorizer(ngram_range=(1, 2))
    mat_name_word = vec_name_word.fit_transform(norm_names)

    vec_flavor = TfidfVectorizer(ngram_range=(1, 2))
    mat_flavor = vec_flavor.fit_transform(norm_flavors)

    print(f"AI Multimodal đã nạp {len(df_cakes)} mẫu bánh (ResNet50 TTA + HSV Masked + TF-IDF chuẩn hóa).")


load_artifacts()


def build_google_fallback(query_text: str):
    clean_q = query_text.strip() or "bánh kem sinh nhật đẹp"
    encoded = quote_plus(clean_q)
    return {
        "suggestedName": clean_q,
        "googleSearchUrl": f"https://www.google.com/search?q={encoded}",
        "googleImagesUrl": f"https://www.google.com/search?tbm=isch&q={encoded}",
    }


def _safe_int(val, default: int = 0) -> int:
    try:
        if val is None or val == "":
            return default
        return int(round(float(val)))
    except Exception:
        return default


def _safe_bool(val) -> bool:
    if isinstance(val, bool):
        return val
    return str(val).strip().lower() in ("true", "1", "yes")


def row_to_product(row, score: float):
    return {
        "id": str(row["id"]),
        "name": str(row["name"]),
        "category": str(row["category"]),
        "categoryLabel": str(row["categoryLabel"]),
        "flavor": str(row["flavor"]),
        "color": str(row["color"]),
        "size": str(row["size"]),
        "priceNumber": _safe_int(row["priceNumber"], 0),
        "priceText": str(row["priceText"]),
        "stock": _safe_int(row["stock"], 0),
        "isOutOfStock": _safe_bool(row["isOutOfStock"]),
        "badge": str(row["badge"]),
        "image": str(row["image"]),
        "sourceUrl": str(row["sourceUrl"]),
        "matchPercent": round(min(99.9, max(0.0, float(score) * 100)), 1),
    }


def _score_name_query(raw_name: str, n: int) -> np.ndarray:
    q_norm = strip_accents(raw_name)
    q_exp = expand_text_for_search(raw_name)
    if not q_norm:
        return np.zeros(n, dtype=np.float32)

    s_char = cosine_similarity(vec_name_char.transform([q_exp]), mat_name_char).flatten()
    s_word = cosine_similarity(vec_name_word.transform([q_exp]), mat_name_word).flatten()

    q_tokens = set(q_norm.split())
    exact_scores = np.zeros(n, dtype=np.float32)
    for i, target in enumerate(norm_names):
        if re.search(rf"(?<![a-z0-9]){re.escape(q_norm)}(?![a-z0-9])", target):
            exact_scores[i] = 1.0
        elif q_tokens:
            t_tokens = set(target.split())
            overlap = len(q_tokens & t_tokens) / len(q_tokens)
            exact_scores[i] = overlap * 0.85

    return np.clip(0.35 * s_char + 0.30 * s_word + 0.35 * exact_scores, 0.0, 1.0).astype(np.float32)


def _score_flavor_query(raw_flavor: str, n: int) -> np.ndarray:
    q_norm = strip_accents(raw_flavor)
    q_exp = expand_text_for_search(raw_flavor)
    if not q_norm:
        return np.zeros(n, dtype=np.float32)

    s_vec = cosine_similarity(vec_flavor.transform([q_exp]), mat_flavor).flatten()
    q_tokens = set(q_norm.split())
    token_scores = np.zeros(n, dtype=np.float32)
    for i, target in enumerate(norm_flavors):
        if re.search(rf"(?<![a-z0-9]){re.escape(q_norm)}(?![a-z0-9])", target):
            token_scores[i] = 1.0
        elif q_tokens:
            t_tokens = set(target.split())
            token_scores[i] = (len(q_tokens & t_tokens) / len(q_tokens)) * 0.8

    return np.clip(0.50 * s_vec + 0.50 * token_scores, 0.0, 1.0).astype(np.float32)


@app.get("/api/ai/health")
def health():
    return {"status": "OK", "loadedCakes": 0 if df_cakes is None else len(df_cakes)}


def _extract_image_scores_sync(content: bytes) -> np.ndarray:
    pil_img = Image.open(io.BytesIO(content))
    pil_img.load()
    q_hist, _ = extract_hsv_histogram_and_colors(pil_img)
    sim_color = np.clip(np.dot(color_histograms, q_hist), 0.0, 1.0)
    try:
        q_emb = extract_deep_embedding(pil_img)
        if q_emb.shape[0] == image_embeddings.shape[1]:
            sim_deep = np.clip(np.dot(image_embeddings, q_emb), 0.0, 1.0)
            return (0.72 * sim_deep + 0.28 * sim_color).astype(np.float32)
    except Exception as err:
        print(f"[Search] ResNet50 unavailable, degrading to HSV color search: {err}")
    return sim_color.astype(np.float32)


@app.post("/api/ai/search")
async def multimodal_search(
    file: Optional[UploadFile] = File(default=None),
    name: str = Form(default=""),
    flavor: str = Form(default=""),
    color: str = Form(default=""),
    size: str = Form(default=""),
):
    if df_cakes is None or image_embeddings is None or color_histograms is None:
        raise HTTPException(status_code=503, detail="Chưa train dữ liệu. Hãy chạy `python build_dataset.py`.")

    clean_name = name.strip()
    clean_flavor = flavor.strip()
    clean_color = color.strip()
    clean_size = size.strip()

    has_image = file is not None and bool(file.filename)
    has_text = any([clean_name, clean_flavor, clean_color, clean_size])

    if not has_image and not has_text:
        raise HTTPException(status_code=400, detail="Vui lòng tải ảnh bánh hoặc nhập ít nhất 1 tiêu chí mô tả.")

    n = len(df_cakes)

    # 1. Tính điểm hình ảnh (ResNet50 đa góc nhìn 72% + HSV lọc nền 28%) trên threadpool
    img_scores = np.zeros(n, dtype=np.float32)
    if has_image:
        chunks = []
        total_read = 0
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            total_read += len(chunk)
            if total_read > MAX_UPLOAD_BYTES:
                raise HTTPException(status_code=413, detail="Ảnh tải lên quá lớn (tối đa 8 MB).")
            chunks.append(chunk)
        content = b"".join(chunks)
        try:
            img_scores = await run_in_threadpool(_extract_image_scores_sync, content)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=400, detail="File tải lên không phải hình ảnh hợp lệ.")

    # 2. Tính điểm mô tả không dấu & mở rộng đồng nghĩa theo từng trường
    text_scores = np.zeros(n, dtype=np.float32)
    total_text_weight = 0.0

    if clean_name:
        w = 0.40
        text_scores += w * _score_name_query(clean_name, n)
        total_text_weight += w

    if clean_flavor:
        w = 0.30
        text_scores += w * _score_flavor_query(clean_flavor, n)
        total_text_weight += w

    if clean_color:
        color_tokens = strip_accents(clean_color).split()
        if color_tokens:
            w = 0.20
            color_key = color_tokens[0]
            s_c = np.array([1.0 if color_key in c else 0.0 for c in norm_colors], dtype=np.float32)
            text_scores += w * s_c
            total_text_weight += w

    if clean_size:
        size_norm = strip_accents(clean_size)
        if size_norm:
            w = 0.10
            if "2 tang" in size_norm or "hai tang" in size_norm or "nhieu tang" in size_norm:
                size_key = "2 tang"
            else:
                m_cm = re.search(r"\b(\d{2}\s*cm)\b", size_norm)
                size_key = m_cm.group(1).replace(" ", "") if m_cm else size_norm
            size_re = re.compile(rf"(?<![a-z0-9]){re.escape(size_key)}(?![a-z0-9])")
            s_s = np.array([1.0 if size_re.search(sz) else 0.0 for sz in norm_sizes], dtype=np.float32)
            text_scores += w * s_s
            total_text_weight += w

    if total_text_weight > 0:
        text_scores = text_scores / total_text_weight

    # 3. Hợp nhất điểm (Ảnh + Mô tả hoặc chỉ 1 trong 2)
    if has_image and has_text:
        final_scores = 0.55 * img_scores + 0.45 * text_scores
        threshold = 0.45
    elif has_image:
        final_scores = img_scores
        threshold = 0.52
    else:
        final_scores = text_scores
        threshold = 0.42

    top_indices = np.argsort(final_scores)[::-1][:8]
    best_score = float(final_scores[top_indices[0]]) if len(top_indices) > 0 else 0.0
    has_good_match = best_score >= threshold

    recommendations = []
    for idx in top_indices:
        sc = float(final_scores[idx])
        if sc >= 0.18:
            recommendations.append(row_to_product(df_cakes.iloc[idx], sc))

    fallback = None
    if not has_good_match:
        parts = [p for p in [clean_name, clean_flavor, clean_color, clean_size] if p]
        fallback_query = f"bánh {' '.join(parts)}" if parts else (
            f"bánh kem {df_cakes.iloc[top_indices[0]]['flavor']} màu {df_cakes.iloc[top_indices[0]]['color']}"
            if len(top_indices) > 0 else "bánh kem sinh nhật đẹp"
        )
        fallback = build_google_fallback(fallback_query)

    return {
        "hasGoodMatch": has_good_match,
        "bestMatchPercent": round(min(99.9, best_score * 100), 1),
        "recommendations": recommendations,
        "googleFallback": fallback,
    }


class ChatRequest(BaseModel):
    message: str


def _has_phrase(text: str, phrase: str) -> bool:
    """Kiểm tra khớp nguyên từ/cụm từ theo ranh giới từ (tránh lỗi 'hi' khớp nhầm vào 'phí', 'thiết')."""
    p = phrase.strip().lower()
    if not p:
        return False
    return bool(re.search(rf"(?<![a-z0-9à-ỹ]){re.escape(p)}(?![a-z0-9à-ỹ])", text))


LH_FAQ_INTENTS = [
    {
        "id": "shipping",
        "strong_phrases": [
            "phí giao hàng", "phí ship", "phí vận chuyển", "giao hàng", "giao bánh",
            "tiền ship", "cước giao", "freeship", "miễn phí ship", "miễn phí vận chuyển",
            "vùng giao", "khu vực giao", "giao lạnh", "giao tận nơi", "ship tận nơi",
            "thủ dầu một", "thuận an", "tân uyên", "củ chi", "giao xa", "ngoại tỉnh", "tỉnh khác",
        ],
        "weak_words": ["ship", "vận chuyển", "tphcm", "hcm", "bình dương"],
        "examples": [
            "phí giao hàng thế nào",
            "tiền ship tính sao vậy shop",
            "giao bánh tới thuận an thủ dầu một có tốn phí không",
            "ship về quận 1 tphcm hết bao nhiêu tiền",
            "shop có nhận giao bánh đi tỉnh xa không",
            "khu vực nào được miễn phí vận chuyển",
        ],
        "reply": (
            "Chính sách giao bánh lạnh tại LH Bakery:\n"
            "- Miễn phí giao hàng (0 ₫): Thủ Dầu Một, Thuận An, Tân Uyên và Củ Chi.\n"
            "- Các quận/huyện khác tại TP. Hồ Chí Minh: 30.000 ₫ phí bảo quản lạnh.\n"
            "- Các tỉnh xa hơn: Hiện tiệm chưa nhận giao để tránh bánh bị chảy kem dọc đường."
        ),
    },
    {
        "id": "payment",
        "strong_phrases": [
            "thanh toán", "chuyển khoản", "số tài khoản", "tài khoản ngân hàng",
            "techcombank", "vietqr", "quét mã", "mã qr", "tiền mặt", "thu hộ",
            "trả tiền", "phương thức thanh toán", "cách thanh toán",
        ],
        "weak_words": ["stk", "cod", "qr", "ngân hàng", "bank"],
        "examples": [
            "cách thanh toán chuyển khoản",
            "shop nhận thanh toán bằng hình thức nào",
            "cho mình xin số tài khoản ngân hàng của tiệm",
            "quét mã qr thanh toán online được không",
            "nhận bánh rồi trả tiền mặt cod có phụ thu không",
        ],
        "reply": (
            "LH Bakery hỗ trợ 2 hình thức thanh toán:\n"
            "- Chuyển khoản ngân hàng (miễn phí thu hộ): Techcombank - STK 7722227722 - Chủ TK HUYNH DUY LUAN. Trang thanh toán có sẵn mã VietQR tự điền đúng số tiền và nội dung.\n"
            "- Tiền mặt khi nhận hàng (COD): Phụ thu 15.000 ₫ phí thu hộ."
        ),
    },
    {
        "id": "custom_cake",
        "strong_phrases": [
            "thiết kế riêng", "bánh thiết kế", "bánh custom", "đặt bánh custom",
            "làm theo mẫu", "làm theo yêu cầu", "bánh theo yêu cầu", "tự thiết kế",
            "vẽ bánh", "đặt riêng", "báo giá bánh", "mẫu riêng",
        ],
        "weak_words": ["custom", "thiết kế", "ghi chữ", "viết chữ"],
        "examples": [
            "đặt bánh thiết kế riêng",
            "mình có ảnh mẫu muốn đặt làm bánh theo yêu cầu",
            "bánh custom tính giá như thế nào",
            "muốn tự chọn kích thước cốt bánh màu kem và viết lời chúc riêng",
            "đặt bánh vẽ hình riêng khoảng bao nhiêu tiền",
        ],
        "reply": (
            "Để đặt bánh thiết kế riêng (Custom Cake), bạn mở mục Thiết kế bánh trên thanh menu:\n"
            "- Tự chọn kích thước (14cm đến 2 tầng), cốt bánh, tông màu, lời chúc và tải ảnh mẫu (giá tối thiểu từ 300.000 ₫, hệ thống tự cộng phụ phí theo từng lựa chọn).\n"
            "- Bạn có thể thêm vào giỏ đặt chung đơn thường hoặc gửi yêu cầu để tiệm báo giá chốt, sau đó bấm Đồng ý và chọn VietQR/COD ngay tại mục Mẫu bánh Custom đã đặt."
        ),
    },
    {
        "id": "voucher_minigame",
        "strong_phrases": [
            "mã giảm giá", "săn voucher", "nhận voucher", "chiến dịch voucher",
            "chơi minigame", "vòng quay may mắn", "bốc thăm may mắn", "cào thẻ",
            "lắc xu", "ghép hình bánh", "mã khuyến mãi", "mã ưu đãi",
        ],
        "weak_words": ["voucher", "minigame", "giảm giá", "code"],
        "examples": [
            "làm sao để có mã giảm giá voucher",
            "chơi minigame nhận quà ở đâu",
            "tiệm đang có chương trình khuyến mãi hay mã giảm giá nào không",
            "bao lâu thì được chơi minigame lại một lần",
        ],
        "reply": (
            "Bạn có thể nhận mã giảm giá tại LH Bakery theo 3 cách:\n"
            "- Vào mục Minigame tham gia 5 trò chơi (Bốc thăm, Vòng quay, Cào thẻ, Lắc xu, Ghép hình 3x3; mặc định mỗi 12 tiếng chơi lại 1 lượt).\n"
            "- Lưu trực tiếp các mã chiến dịch khuyến mãi đang mở trong trang Tài khoản hoặc nhập mã ở bước Thanh toán (hỗ trợ giảm tiền mặt, giảm theo % và Freeship).\n"
            "- Đánh giá đơn hàng đã hoàn tất để tích điểm (đủ 5 điểm đổi được 1 Voucher)."
        ),
    },
    {
        "id": "order_cancel_tracking",
        "strong_phrases": [
            "hủy đơn", "hoàn tiền", "theo dõi đơn", "kiểm tra đơn", "trạng thái đơn",
            "đơn hàng của tôi", "xác nhận nhận hàng", "đã nhận hàng", "bao lâu giao tới",
        ],
        "weak_words": ["hủy", "tracking"],
        "examples": [
            "làm sao để xem đơn hàng đang giao tới đâu",
            "mình lỡ đặt nhầm muốn hủy đơn hàng được không",
            "hủy đơn đã chuyển khoản thì bao lâu nhận lại được tiền",
            "xem lịch sử đặt bánh ở chỗ nào",
        ],
        "reply": (
            "Về theo dõi và hủy đơn hàng:\n"
            "- Bạn vào mục Theo dõi đơn hàng (trong menu Tài khoản) để xem từng chặng từ Đang chuẩn bị, Đang giao đến Đã giao và bấm Xác nhận đã nhận hàng.\n"
            "- Khi đơn chưa giao xong, bạn có thể bấm Hủy đơn kèm lý do; hệ thống sẽ tự mở lại Voucher và hoàn tồn kho. Với đơn đã chuyển khoản, tiệm sẽ kiểm tra và hoàn tiền trong khoảng 5 - 10 phút."
        ),
    },
    {
        "id": "loyalty_tier",
        "strong_phrases": [
            "hạng thành viên", "tích điểm", "đổi điểm", "điểm thưởng",
            "hạng vàng", "hạng bạc", "hạng đồng", "khách hàng tiềm năng", "phân hạng",
        ],
        "weak_words": ["điểm tích lũy", "loyalty"],
        "examples": [
            "tích điểm đổi voucher tính như thế nào",
            "làm sao để lên hạng thành viên vàng bạc đồng",
            "bao nhiêu điểm thì đổi được mã giảm giá",
        ],
        "reply": (
            "Chính sách tích điểm và hạng thành viên tại LH Bakery:\n"
            "- Mỗi đơn hàng hoàn tất sau khi bạn chấm sao đánh giá sẽ cộng +1 điểm tích lũy; đủ 5 điểm bạn đổi được 1 Voucher tại trang Tài khoản.\n"
            "- Hạng thành viên tính theo số đơn hoàn tất: Khách mới (0 đơn), Tiềm năng (từ 1 đơn), Đồng (trên 5 đơn), Bạc (trên 10 đơn) và Vàng (trên 20 đơn)."
        ),
    },
    {
        "id": "ai_image_search",
        "strong_phrases": [
            "tìm bánh bằng ảnh", "tìm bằng hình ảnh", "tìm theo ảnh",
            "tải ảnh tìm bánh", "có ảnh mẫu", "tìm bánh giống ảnh",
        ],
        "weak_words": [],
        "examples": [
            "mình có lưu tấm hình bánh trên mạng muốn tìm mẫu giống ở tiệm",
            "cách dùng tính năng tìm bánh thông minh bằng hình ảnh",
            "tải ảnh lên để web gợi ý bánh tương tự ở đâu",
        ],
        "reply": (
            "Nếu có sẵn ảnh chiếc bánh ưng ý, bạn bấm vào mục Tìm bánh bằng ảnh trên thanh menu, tải ảnh lên (có thể chọn kèm hương vị, màu sắc hoặc kích thước). Hệ thống AI sẽ đối chiếu hình dáng và màu kem để gợi ý các mẫu giống nhất đang có tại tiệm."
        ),
    },
    {
        "id": "storage_accessories",
        "strong_phrases": [
            "bảo quản", "để được bao lâu", "hạn sử dụng", "để tủ lạnh",
            "tặng kèm", "phụ kiện", "nến", "dao cắt bánh", "thiệp", "đặt trước bao lâu",
        ],
        "weak_words": ["ngăn mát", "hạn dùng"],
        "examples": [
            "bánh kem mua về để tủ lạnh ăn được mấy ngày",
            "mua bánh có được tặng kèm nến dao dĩa và thiệp chúc mừng không",
            "cần đặt bánh trước bao lâu thì tiệm giao kịp",
        ],
        "reply": (
            "Thông tin bảo quản và phụ kiện đi kèm:\n"
            "- Bánh được làm mới trong ngày, bảo quản ở ngăn mát tủ lạnh (2 - 6 độ C) dùng ngon nhất trong 2 - 3 ngày.\n"
            "- Mỗi đơn bánh kem đều tặng kèm bộ dao cắt, dĩa, muỗng, nến sinh nhật và hỗ trợ ghi lời chúc miễn phí. Với bánh có sẵn tiệm giao lạnh trong khoảng 2 giờ; bánh thiết kế riêng bạn nên đặt trước từ 1 ngày."
        ),
    },
    {
        "id": "contact_address",
        "strong_phrases": [
            "địa chỉ", "ở đâu", "chủ shop", "chủ tiệm", "số điện thoại",
            "liên hệ", "hotline", "gmail", "email shop", "cửa hàng ở đâu",
        ],
        "weak_words": ["sđt", "zalo", "facebook", "instagram"],
        "examples": [
            "địa chỉ cửa hàng lh bakery nằm ở đâu",
            "cho mình xin số điện thoại zalo hoặc gmail liên hệ chủ tiệm",
            "thông tin giới thiệu về tiệm bánh lh bakery",
        ],
        "reply": (
            "Thông tin liên hệ LH Bakery:\n"
            "- Chủ cửa hàng: Huỳnh Duy Luân\n"
            "- Địa chỉ: Phường Phú Lợi, TP. Hồ Chí Minh\n"
            "- Điện thoại / Zalo: 0395566131\n"
            "- Gmail hỗ trợ: 2224802010637@student.tdmu.edu.vn\n"
            "Bạn cũng có thể bấm biểu tượng tai nghe ngay phía trên nút chat để gọi hoặc sao chép nhanh thông tin."
        ),
    },
    {
        "id": "thanks_bye",
        "strong_phrases": ["cảm ơn", "cám ơn", "thank you", "thanks", "tạm biệt", "bye"],
        "weak_words": ["tks"],
        "examples": ["cảm ơn shop nhiều nhé", "ok cảm ơn bạn"],
        "reply": "Rất vui được hỗ trợ bạn! Nếu cần tìm mẫu bánh hay tư vấn đặt hàng thêm, bạn cứ nhắn mình bất cứ lúc nào nhé.",
    },
]

GREETING_PHRASES = [
    "xin chào", "chào shop", "chào tiệm", "chào bạn", "chào ad",
    "hello", "hi", "hey", "alo", "shop ơi", "ad ơi", "chào",
]

# Huấn luyện sẵn bộ phân lớp TF-IDF ngữ nghĩa nhẹ cho các câu hỏi FAQ
_FAQ_SAMPLES_NORM = []
_FAQ_SAMPLE_IDS = []
for _intent in LH_FAQ_INTENTS:
    for _ex in _intent["examples"] + _intent["strong_phrases"]:
        _FAQ_SAMPLES_NORM.append(strip_accents(_ex))
        _FAQ_SAMPLE_IDS.append(_intent["id"])

_FAQ_WORD_VEC = TfidfVectorizer(ngram_range=(1, 2))
_FAQ_WORD_MAT = _FAQ_WORD_VEC.fit_transform(_FAQ_SAMPLES_NORM)
_FAQ_CHAR_VEC = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
_FAQ_CHAR_MAT = _FAQ_CHAR_VEC.fit_transform(_FAQ_SAMPLES_NORM)
_INTENT_BY_ID = {it["id"]: it for it in LH_FAQ_INTENTS}

CHAT_STOPWORDS = {
    "goi", "y", "tu", "van", "cho", "minh", "em", "anh", "chi", "ban", "shop", "tiem",
    "ad", "oi", "hoi", "tim", "xem", "muon", "can", "mua", "dat", "thu", "vai", "mot",
    "so", "cac", "nhung", "mau", "loai", "dong", "chiec", "cai", "nao", "gi", "ngon",
    "dep", "xin", "chao", "hi", "hello", "hey", "alo", "cam", "on", "thanks", "thank",
    "voi", "nhe", "nha", "a", "ko", "khong", "co", "gia", "bao", "nhieu", "khoang",
    "tam", "duoi", "tren", "den", "re", "nhat", "mac", "tien", "vnd", "nghin", "ngan",
    "tram", "lh", "bakery", "con", "hang", "mau", "size",
}

PRODUCT_INTENT_WORDS = {
    "banh", "kem", "bap", "dau", "socola", "choco", "chocolate", "matcha", "tra xanh",
    "tiramisu", "mousse", "cheese", "pho mai", "rau cau", "sinh nhat", "cuoi", "mini",
    "tea break", "nuong", "quy", "xoai", "cam tuoi", "vi cam", "banh cam", "dua",
    "kem bo", "gelato", "sua chua", "vani", "red velvet", "2 tang", "gato", "gateaux",
    "tart", "black forest", "danish",
}

UNAVAILABLE_READY_FLAVORS = [
    (("tiramisu", "ca phe", "coffee"), "Tiramisu / Cà phê"),
    (("matcha", "tra xanh", "green tea"), "Matcha trà xanh"),
    (("red velvet", "do nhung"), "Red Velvet"),
    (("sau rieng",), "Sầu riêng"),
    (("viet quat", "blueberry"), "Việt quất"),
]

SAVORY_KEYWORDS = ("banh mi", "xuc xich", "thit heo", "nhan bo", "xop bo", "jambon")

COLOR_HINTS_MAP = {
    "hong": "hong",
    "trang": "trang",
    "vang": "vang",
    "nau": "nau",
    "xanh": "xanh",
    "do": "do",
    "tim": "tim",
    "mau cam": "cam",
}

SIZE_HINTS_MAP = {
    "mini": "14cm",
    "nho": "14cm",
    "14cm": "14cm",
    "16cm": "16cm",
    "20cm": "20cm",
    "24cm": "24cm",
    "2 tang": "2 tang",
    "hai tang": "2 tang",
}


def _parse_money_token(num_str: str, unit_str: str) -> int:
    val = float(num_str.replace(",", "."))
    u = (unit_str or "").strip().lower()
    if u in ("tr", "trieu"):
        return int(round(val * 1_000_000))
    if u in ("k", "nghin", "ngan"):
        return int(round(val * 1_000))
    if u == "tram":
        return int(round(val * 100_000))
    if val < 1000:
        return int(round(val * 1_000))
    return int(round(val))


def _extract_price_filter(msg_norm: str, raw_lower: str):
    """Nhận diện khoảng giá khách yêu cầu (VD: 'dưới 300k', 'từ 200k đến 400k', 'bánh < 300k', '200k-400k', 'dưới 1.5tr')."""
    text = re.sub(r"(\d)\.(\d{3})(?!\d)", r"\1\2", raw_lower)
    text_ops = strip_accents_keep_ops(text)
    text_norm = strip_accents(text)

    min_p, max_p, target_p, sort_mode = None, None, None, None
    if any(p in text_norm for p in ("re nhat", "gia re", "gia mem", "tiet kiem", "binh dan")):
        sort_mode = "asc"
    elif any(p in text_norm for p in ("dat nhat", "mac nhat", "cao cap", "sang trong")):
        sort_mode = "desc"

    # Khoảng "từ X đến Y" hoặc "200k-400k"
    m_range = re.search(
        r"(?:tu\s+)?(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|d|vnd)?\s*(?:den|toi|-)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|d|vnd)?",
        text_ops,
    )
    if m_range and (m_range.group(2) or m_range.group(4) or float(m_range.group(3).replace(",", ".")) >= 50):
        u2 = m_range.group(4) or m_range.group(2) or "k"
        u1 = m_range.group(2) or u2
        p1 = _parse_money_token(m_range.group(1), u1)
        p2 = _parse_money_token(m_range.group(3), u2)
        if 10_000 <= p1 <= 5_000_000 and 10_000 <= p2 <= 5_000_000:
            return min(p1, p2), max(p1, p2), None, sort_mode

    # Dưới X / tối đa X / không quá X / < X / <= X
    m_max = re.search(
        r"(?:duoi|nho hon|it hon|toi da|khong qua|<=|<)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tram|tr|trieu|d|vnd)?",
        text_ops,
    )
    if m_max:
        p = _parse_money_token(m_max.group(1), m_max.group(2) or "k")
        if 15_000 <= p <= 5_000_000:
            max_p = p

    # Trên X / từ X trở lên / > X / >= X
    m_min = re.search(
        r"(?:tren|lon hon|nhieu hon|toi thieu|>=|>)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tram|tr|trieu|d|vnd)?",
        text_ops,
    )
    if m_min:
        p = _parse_money_token(m_min.group(1), m_min.group(2) or "k")
        if 15_000 <= p <= 5_000_000:
            min_p = p

    # Khoảng / tầm X
    if min_p is None and max_p is None:
        m_mid = re.search(
            r"(?:khoang|tam|quanh|gia)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tram|tr|trieu|d|vnd)",
            text_ops,
        )
        if not m_mid:
            m_mid = re.search(r"\b(\d{2,3})\s*(k|nghin|ngan)\b", text_ops)
        if m_mid:
            p = _parse_money_token(m_mid.group(1), m_mid.group(2))
            if 15_000 <= p <= 5_000_000:
                target_p = p
                min_p = int(p * 0.72)
                max_p = int(p * 1.28)

    return min_p, max_p, target_p, sort_mode


def _score_faq_intents(msg_lower: str, msg_norm: str):
    """Chấm điểm kết hợp cụm từ ranh giới từ + độ tương đồng TF-IDF ngữ nghĩa."""
    scores = {it["id"]: 0.0 for it in LH_FAQ_INTENTS}

    for it in LH_FAQ_INTENTS:
        iid = it["id"]
        for phrase in it["strong_phrases"]:
            p_norm = strip_accents(phrase)
            if _has_phrase(msg_lower, phrase) or _has_phrase(msg_norm, p_norm):
                # Cụm càng dài càng đặc trưng
                scores[iid] += 1.0 + 0.18 * len(p_norm.split())
        for w in it["weak_words"]:
            w_norm = strip_accents(w)
            if _has_phrase(msg_lower, w) or _has_phrase(msg_norm, w_norm):
                scores[iid] += 0.55

    if msg_norm:
        sim_w = cosine_similarity(_FAQ_WORD_VEC.transform([msg_norm]), _FAQ_WORD_MAT).flatten()
        sim_c = cosine_similarity(_FAQ_CHAR_VEC.transform([msg_norm]), _FAQ_CHAR_MAT).flatten()
        sim = 0.6 * sim_w + 0.4 * sim_c
        best_per_intent = {}
        for idx, iid in enumerate(_FAQ_SAMPLE_IDS):
            sc = float(sim[idx])
            if sc > best_per_intent.get(iid, 0.0):
                best_per_intent[iid] = sc
        for iid, sc in best_per_intent.items():
            if sc >= 0.42:
                scores[iid] += sc * 1.15

    ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    return ranked


def _clean_product_query(msg_norm: str) -> str:
    # Xóa cụm 'cam on' trước để không lẫn với vị cam
    cleaned = re.sub(r"\bcam\s+on\b", " ", msg_norm)
    cleaned = re.sub(r"\bmau\s+(hong|trang|vang|nau|xanh|do|tim|cam)\b", " ", cleaned)
    cleaned = re.sub(r"\b\d+\s*(k|nghin|ngan|tram|tr|trieu|vnd|d|cm)?\b", " ", cleaned)
    keep_cam = any(_has_phrase(cleaned, p) for p in ("vi cam", "banh cam", "cam tuoi", "orange"))
    tokens = []
    for t in cleaned.split():
        if t == "cam" and keep_cam:
            tokens.append(t)
        elif t not in CHAT_STOPWORDS and len(t) > 1:
            tokens.append(t)
    # Nếu đã có từ khóa hương vị / dòng bánh cụ thể thì bỏ từ chung 'banh' để không khớp lan man sang Bánh mì
    specific = [t for t in tokens if t not in ("banh", "kem")]
    if specific:
        return " ".join(specific).strip()
    return " ".join(tokens).strip()


def _dedupe_picked_products(pool, df, limit: int = 3):
    picked = []
    seen_names = set()
    for idx, sc, price in pool:
        nm = strip_accents(str(df.iloc[idx]["name"]))
        # Bỏ hậu tố '- m1', '- m2' khi trùng cùng một mẫu bánh
        nm_base = re.sub(r"\s+m[12]$", "", nm).strip()
        if nm_base in seen_names:
            continue
        seen_names.add(nm_base)
        picked.append((idx, sc, price))
        if len(picked) >= limit:
            break
    return picked


def _search_products_for_chat(raw_msg: str, msg_norm: str):
    if df_cakes is None or vec_name_word is None or vec_flavor is None or len(df_cakes) == 0:
        return [], ""

    n = len(df_cakes)
    min_p, max_p, target_p, sort_mode = _extract_price_filter(msg_norm, raw_msg.lower())
    msg_no_thanks = re.sub(r"\bcam\s+on\b", " ", msg_norm)

    # Kiểm tra nếu khách hỏi đích danh một vị bánh chưa có sẵn trong 192 mẫu crawl
    for kw_tuple, flavor_label in UNAVAILABLE_READY_FLAVORS:
        if any(_has_phrase(msg_no_thanks, k) for k in kw_tuple):
            # Kiểm tra xem DB có mẫu nào khớp thật sự không (phòng trường hợp Admin mới thêm bánh Tiramisu/Matcha)
            direct_hits = [
                i for i in range(n)
                if any(_has_phrase(norm_names[i], k) or _has_phrase(norm_flavors[i], k) for k in kw_tuple)
                and not bool(df_cakes.iloc[i]["isOutOfStock"])
            ]
            if not direct_hits:
                alt_scores = _score_flavor_query("cheese pho mai socola mousse", n)
                alt_pool = [
                    (i, float(alt_scores[i]), int(df_cakes.iloc[i]["priceNumber"] or 0))
                    for i in range(n)
                    if not bool(df_cakes.iloc[i]["isOutOfStock"])
                    and not any(sv in norm_names[i] for sv in SAVORY_KEYWORDS)
                ]
                alt_pool.sort(key=lambda x: x[1], reverse=True)
                alt_picked = _dedupe_picked_products(alt_pool, df_cakes, 3)
                alt_prods = [row_to_product(df_cakes.iloc[idx], max(sc, 0.35)) for idx, sc, _ in alt_picked]
                return (
                    alt_prods,
                    f"Hiện danh mục bánh làm sẵn tại tiệm chưa có mẫu vị {flavor_label}. Bạn có thể vào mục Thiết kế bánh để đặt làm riêng vị {flavor_label} theo yêu cầu (từ 300.000 ₫), hoặc tham khảo các mẫu Cheese Cake và Socola gần vị nhất dưới đây nhé:",
                )

    core_q = _clean_product_query(msg_no_thanks)

    # Phát hiện màu, kích thước, tag nổi bật trong câu hỏi
    asked_color = None
    for ck, cv in COLOR_HINTS_MAP.items():
        if _has_phrase(msg_no_thanks, ck if " " in ck else f"mau {ck}") or (
            ck not in ("mau cam", "do") and _has_phrase(msg_no_thanks, ck)
        ):
            asked_color = cv
            break

    asked_size = None
    for sk, sv in SIZE_HINTS_MAP.items():
        if _has_phrase(msg_no_thanks, sk):
            asked_size = sv
            break

    want_hot = any(_has_phrase(msg_no_thanks, k) for k in ("ban chay", "hot", "noi bat", "pho bien", "ngon nhat"))
    want_sale = any(_has_phrase(msg_no_thanks, k) for k in ("dang sale", "khuyen mai", "dang giam"))
    want_new = any(_has_phrase(msg_no_thanks, k) for k in ("banh moi", "mau moi", "bo suu tap moi"))
    want_savory = any(_has_phrase(msg_no_thanks, k) for k in ("banh mi", "banh man", "xuc xich", "jambon", "danish", "banh nuong"))
    want_whole_cake = any(_has_phrase(msg_no_thanks, k) for k in ("sinh nhat", "banh kem", "2 tang", "16cm", "20cm", "24cm"))

    base_scores = (
        0.52 * _score_name_query(core_q, n) + 0.48 * _score_flavor_query(core_q, n)
        if core_q
        else np.zeros(n, dtype=np.float32)
    )

    if asked_color:
        c_bonus = np.array([0.35 if asked_color in c else 0.0 for c in norm_colors], dtype=np.float32)
        base_scores += c_bonus

    if asked_size:
        s_bonus = np.array([0.35 if asked_size in sz else 0.0 for sz in norm_sizes], dtype=np.float32)
        base_scores += s_bonus

    candidates = []
    slice_fallback = []
    for idx in range(n):
        row = df_cakes.iloc[idx]
        price = _safe_int(row["priceNumber"], 0)
        stock_val = _safe_int(row["stock"], 0)
        out_of_stock = _safe_bool(row["isOutOfStock"]) or stock_val <= 0
        if out_of_stock:
            continue
        if not want_savory and any(sv in norm_names[idx] for sv in SAVORY_KEYWORDS):
            continue
        if min_p is not None and price < min_p:
            continue
        if max_p is not None and price > max_p:
            continue

        sc = float(base_scores[idx])
        raw_name_clean = str(row["name"] or "").strip()
        if raw_name_clean.isdigit() or (len(raw_name_clean) <= 3 and not any(ch.isdigit() for ch in raw_name_clean)):
            sc -= 0.18
        badge_norm = strip_accents(str(row["badge"]))
        cat_norm = strip_accents(str(row["categoryLabel"]))
        if want_hot and ("hot" in badge_norm or "chay" in badge_norm):
            sc += 0.25
        if want_sale and ("sale" in badge_norm or "giam" in badge_norm):
            sc += 0.25
        if want_new and ("new" in badge_norm or "moi" in badge_norm or "moi" in cat_norm):
            sc += 0.25
        if target_p and price > 0:
            closeness = max(0.0, 1.0 - abs(price - target_p) / max(target_p, 1))
            sc += 0.22 * closeness

        if want_whole_cake and sort_mode == "asc" and price < 120_000 and "hop" in norm_names[idx]:
            slice_fallback.append((idx, sc, price))
            continue

        candidates.append((idx, sc, price))

    if not candidates and slice_fallback:
        candidates = slice_fallback

    if not candidates:
        return [], "Hiện tiệm chưa có mẫu bánh còn hàng nằm đúng khoảng tiêu chí này. Bạn thử nới rộng tầm giá hoặc đặt bánh thiết kế riêng (từ 300.000 ₫) nhé!"

    has_filter_cue = (
        min_p is not None
        or max_p is not None
        or sort_mode is not None
        or asked_color is not None
        or asked_size is not None
        or want_hot
        or want_sale
        or want_new
    )

    if not core_q and not has_filter_cue:
        return [], ""

    if sort_mode == "asc":
        filtered = [c for c in candidates if (c[1] >= 0.16 or not core_q)]
        pool = filtered if filtered else candidates
        pool.sort(key=lambda x: (x[2], -x[1]))
    elif sort_mode == "desc":
        filtered = [c for c in candidates if (c[1] >= 0.16 or not core_q)]
        pool = filtered if filtered else candidates
        pool.sort(key=lambda x: (-x[2], -x[1]))
    else:
        pool = sorted(candidates, key=lambda x: x[1], reverse=True)

    best_sc = pool[0][1]
    if not has_filter_cue and best_sc < 0.22:
        return [], ""

    valid_pool = pool if has_filter_cue else [c for c in pool if c[1] >= 0.18]
    picked = _dedupe_picked_products(valid_pool, df_cakes, 3)
    if not picked:
        return [], ""

    products = [row_to_product(df_cakes.iloc[idx], max(sc, 0.28)) for idx, sc, _ in picked]

    asking_price = any(_has_phrase(msg_no_thanks, k) for k in ("bao nhieu", "gia sao", "gia the nao", "may tien")) or (
        _has_phrase(msg_no_thanks, "gia") and target_p is None
    )
    if asking_price and products:
        prices = [p["priceNumber"] for p in products if p["priceNumber"] > 0]
        if len(prices) == 1 or (prices and min(prices) == max(prices)):
            price_note = f" (mức giá khoảng {prices[0]:,} ₫)".replace(",", ".")
        elif prices:
            price_note = f" (tầm giá từ {min(prices):,} ₫ đến {max(prices):,} ₫)".replace(",", ".")
        else:
            price_note = ""
        reply = f"Mình tìm thấy các mẫu bánh phù hợp tại LH Bakery{price_note}. Bạn bấm vào thẻ bánh bên dưới để xem chi tiết nhé:"
    elif max_p is not None and min_p is not None and target_p is None:
        reply = f"Dưới đây là các mẫu bánh trong tầm giá {min_p:,} ₫ - {max_p:,} ₫ đang có sẵn tại tiệm:".replace(",", ".")
    elif max_p is not None and target_p is None:
        reply = f"Dưới đây là một số mẫu bánh dưới {max_p:,} ₫ đang còn sẵn tại LH Bakery:".replace(",", ".")
    elif min_p is not None and target_p is None:
        reply = f"Dưới đây là một số mẫu bánh từ {min_p:,} ₫ trở lên phù hợp với yêu cầu của bạn:".replace(",", ".")
    elif sort_mode == "asc":
        reply = "Dưới đây là những mẫu bánh ngọt có mức giá tiết kiệm nhất đang có sẵn tại LH Bakery:"
    else:
        reply = "Mình gợi ý các mẫu bánh tại LH Bakery phù hợp nhất với yêu cầu của bạn (bấm vào bánh để xem chi tiết):"

    return products, reply


@app.post("/api/ai/chat")
def bakery_chatbot(payload: ChatRequest):
    raw_msg = (payload.message or "").strip()
    if not raw_msg:
        raise HTTPException(status_code=400, detail="Vui lòng nhập nội dung câu hỏi.")

    msg_lower = raw_msg.lower()
    msg_norm = strip_accents(raw_msg)

    has_greeting = any(
        _has_phrase(msg_lower, g) or _has_phrase(msg_norm, strip_accents(g))
        for g in GREETING_PHRASES
    )

    # 1. Chấm điểm các nhóm câu hỏi chính sách / nghiệp vụ cửa hàng
    ranked_intents = _score_faq_intents(msg_lower, msg_norm)
    top_id, top_score = ranked_intents[0]
    second_id, second_score = ranked_intents[1]

    # Kiểm tra xem khách có đang muốn tìm / hỏi giá một loại bánh cụ thể không
    min_p, max_p, _, sort_mode = _extract_price_filter(msg_norm, msg_lower)
    has_product_cue = (
        any(_has_phrase(msg_norm, pw) for pw in PRODUCT_INTENT_WORDS if pw != "banh")
        or min_p is not None
        or max_p is not None
        or sort_mode is not None
        or any(_has_phrase(msg_norm, k) for k in ("goi y", "tu van banh", "mau banh", "ban chay", "thuc don", "menu"))
    )

    # Nếu câu hỏi chính sách rõ ràng (không bị lẫn với câu tìm sản phẩm thuần túy)
    if top_score >= 0.95 and not (top_id == "thanks_bye" and has_product_cue):
        replies = [_INTENT_BY_ID[top_id]["reply"]]
        # Nếu khách hỏi gộp 2 chính sách trong cùng 1 câu (VD: phí ship và thanh toán)
        if second_score >= 1.15 and second_id != "thanks_bye":
            replies.append(_INTENT_BY_ID[second_id]["reply"])

        products = []
        # Nếu khách vừa hỏi chính sách vừa hỏi gợi ý mẫu bánh cụ thể -> đính kèm thêm thẻ bánh
        if has_product_cue and top_id not in ("custom_cake", "ai_image_search"):
            prods, _ = _search_products_for_chat(raw_msg, msg_norm)
            products = prods

        prefix = "Chào bạn! " if (has_greeting and len(msg_norm.split()) > 3) else ""
        return {"reply": prefix + "\n\n".join(replies), "products": products}

    # 2. Tìm kiếm và gợi ý sản phẩm theo tên, hương vị, màu sắc, kích thước và tầm giá
    products, prod_reply = _search_products_for_chat(raw_msg, msg_norm)
    if products or prod_reply:
        prefix = "Chào bạn! " if has_greeting else ""
        return {"reply": prefix + prod_reply, "products": products}

    # 3. Hỏi chung về thực đơn / các loại bánh của tiệm
    is_general_bakery = (
        _has_phrase(msg_norm, "banh")
        or _has_phrase(msg_norm, "menu")
        or _has_phrase(msg_norm, "thuc don")
        or any(_has_phrase(msg_norm, pw) for pw in PRODUCT_INTENT_WORDS)
    )
    if is_general_bakery:
        return {
            "reply": (
                "LH Bakery hiện có gần 200 mẫu gồm Bánh kem sinh nhật, Bánh bắp phô mai, Cheese Cake, Bánh bông lan, "
                "Mousse trái cây, Rau câu và Bánh nướng (tầm giá từ 18.000 ₫ đến 600.000 ₫), cùng dịch vụ đặt bánh thiết kế riêng. "
                "Bạn thích vị bánh nào hoặc tầm giá khoảng bao nhiêu để mình lọc mẫu phù hợp nhé?"
            ),
            "products": [],
        }

    # 4. Nếu khớp vừa phải một intent FAQ (qua độ tương đồng ngữ nghĩa TF-IDF)
    if top_score >= 0.55:
        return {"reply": _INTENT_BY_ID[top_id]["reply"], "products": []}

    # 5. Lời chào thuần túy (chỉ trả lời chào khi không kèm câu hỏi cụ thể)
    if has_greeting:
        return {
            "reply": "Xin chào! Mình là trợ lý tư vấn của LH Bakery. Bạn muốn tìm vị bánh nào, hỏi tầm giá, đặt bánh thiết kế riêng hay xem phí giao hàng và cách thanh toán ạ?",
            "products": [],
        }

    return {
        "reply": (
            "Mình chưa rõ câu hỏi này lắm. Mình có thể giúp bạn tìm mẫu bánh theo vị hoặc tầm giá (ví dụ: bánh bắp, bánh dâu dưới 350k), "
            "tư vấn đặt bánh thiết kế riêng, phí giao hàng, thanh toán VietQR hoặc săn mã giảm giá nhé!"
        ),
        "products": [],
    }


class ModerateCommentRequest(BaseModel):
    content: str


_SPAM_URL_RE = re.compile(r"(https?://|www\.|bit\.ly|t\.me/|zalo\.me|casino|vay\s*tien|no\s*hu|kiem\s*tien|click\s*here)", re.I)
_REPEAT_CHAR_RE = re.compile(r"(.)\1{6,}")


_AMBIGUOUS_UNACCENTED_VN = {
    "du", "diu", "diem", "sang", "lon", "cho", "bo", "me", "ma", "con", "toi", "boi", "biz", "de",
    "ban", "hang", "cao", "an", "cu", "mut", "chim", "bu", "da", "phe",
    "di", "duy", "dai", "mong", "ham", "cut", "lo", "lu", "bi", "ba",
}

_VN_EN_FALSE_POSITIVES = {"mong", "cut", "lon", "di", "duy", "dai", "ham", "ban", "con", "bo", "ba"}

_DEFAULT_VN_ACCENTED_BAD = (
    "đm", "đmm", "đéo", "đụ", "địt", "lồn", "cặc", "buồi", "óc chó", "chó đẻ",
    "khốn nạn", "mất dạy", "rác rưởi", "cứt", "đĩ", "đồ ngu", "ngu vãi",
)


def _has_vn_diacritics(text: str) -> bool:
    return any(ord(ch) > 127 for ch in (text or ""))


def _find_matched_profanity(norm_text: str, raw_text: str = ""):
    hits = []
    padded_norm = f" {norm_text} "
    padded_raw = f" {(raw_text or '').lower()} "
    has_diacritics = _has_vn_diacritics(raw_text)

    vn_accented_list = list(mod_lexicon.get("vn_accented", [])) + list(_DEFAULT_VN_ACCENTED_BAD)
    for w in dict.fromkeys(vn_accented_list):
        if len(w) >= 2 and re.search(rf"(?<![a-z0-9à-ỹ]){re.escape(w)}(?![a-z0-9à-ỹ])", padded_raw):
            hits.append(w)

    for w in mod_lexicon.get("vn", []):
        if len(w) < 2 or w.startswith("#") or not any(c.isalnum() for c in w):
            continue
        # Tránh nhận nhầm từ tiếng Việt phổ thông (đủ->du, dịu->diu, điểm->diem, đi->di, duy, dài->dai, mong...)
        if " " not in w and w in _AMBIGUOUS_UNACCENTED_VN:
            continue
        if re.search(rf"(?<![a-z0-9]){re.escape(w)}(?![a-z0-9])", padded_norm):
            hits.append(w)

    for w in mod_lexicon.get("en", []):
        if len(w) < 3 or w.startswith("#"):
            continue
        if has_diacritics and w in _VN_EN_FALSE_POSITIVES:
            continue
        if re.search(rf"(?<![a-z0-9]){re.escape(w)}(?![a-z0-9])", padded_norm):
            hits.append(w)
    return list(dict.fromkeys(hits))[:5]


@app.post("/api/ai/moderate-comment")
def moderate_comment(payload: ModerateCommentRequest):
    raw_content = (payload.content or "").strip()
    if not raw_content:
        raise HTTPException(status_code=400, detail="Thiếu nội dung bình luận.")

    raw_lower = raw_content.lower()
    norm_content = strip_accents(raw_content)
    matched_terms = _find_matched_profanity(norm_content, raw_content)
    # Kiểm tra link/spam trên chuỗi gốc trước khi strip_accents xóa mất ':', '/', '.'
    is_spam_pattern = bool(
        _SPAM_URL_RE.search(raw_lower)
        or _SPAM_URL_RE.search(norm_content)
        or _REPEAT_CHAR_RE.search(raw_lower)
    )

    ml_label = "CLEAN"
    ml_conf = 0.75
    if mod_pipeline is not None:
        probs = mod_pipeline.predict_proba([norm_content])[0]
        classes = list(mod_pipeline.classes_)
        best_i = int(np.argmax(probs))
        ml_label = str(classes[best_i])
        ml_conf = float(probs[best_i])

    # Kết hợp ML + Lexicon + Spam Regex
    if matched_terms:
        final_label = "TOXIC"
        is_flagged = True
        confidence = max(0.92, ml_conf)
        reason = f"Phát hiện ngôn từ thô tục/xúc phạm ({', '.join(matched_terms[:3])})"
    elif is_spam_pattern:
        final_label = "SPAM"
        is_flagged = True
        confidence = max(0.93, ml_conf)
        reason = "Phát hiện nội dung quảng cáo, đường link hoặc spam ký tự"
    elif ml_label in ("TOXIC", "SPAM") and ml_conf >= 0.68:
        final_label = ml_label
        is_flagged = True
        confidence = ml_conf
        reason = (
            "Phát hiện dấu hiệu spam / quảng cáo"
            if ml_label == "SPAM"
            else "Phát hiện ngôn từ không phù hợp / vi phạm tiêu chuẩn cộng đồng"
        )
    else:
        final_label = "CLEAN"
        is_flagged = False
        confidence = ml_conf if ml_label == "CLEAN" else 0.75
        reason = "Bình luận hợp lệ"

    return {
        "label": final_label,
        "isFlagged": is_flagged,
        "confidence": round(confidence, 3),
        "reason": reason,
        "matchedTerms": matched_terms,
    }


class ForecastRequest(BaseModel):
    avg_daily_revenue_k: float
    recent_7d_vs_prev_7d: float = 1.0
    weekend_share: float = 0.45
    avg_order_value_k: float = 300.0
    bank_ratio: float = 0.5
    cancel_rate: float = 0.05
    out_of_stock_ratio: float = 0.1
    avg_rating: float = 4.6
    custom_order_ratio: float = 0.1
    seasonality_factor: float = 1.1


@app.post("/api/ai/predict-next-month")
def predict_next_month(payload: ForecastRequest):
    if forecast_artifact is None:
        raise HTTPException(status_code=503, detail="Chưa nạp mô hình dự báo demand_forecaster.joblib")

    cols = forecast_artifact["feature_columns"]
    row_dict = payload.model_dump()
    raw_daily_k = max(0.0, float(row_dict.get("avg_daily_revenue_k", 0.0)))

    # Mô hình huấn luyện trên miền [350, 4800] (nghìn đ/ngày); nếu ngoài miền, chuẩn hóa quy mô để tránh lệch ngoại suy
    scale_factor = 1.0
    if raw_daily_k > 0 and raw_daily_k < 350.0:
        scale_factor = raw_daily_k / 1000.0
        row_dict["avg_daily_revenue_k"] = 1000.0
    elif raw_daily_k > 4800.0:
        scale_factor = raw_daily_k / 3000.0
        row_dict["avg_daily_revenue_k"] = 3000.0

    X_in = pd.DataFrame([[float(row_dict.get(c, 0.0)) for c in cols]], columns=cols)

    gbr = forecast_artifact["gbr"]
    ridge = forecast_artifact["ridge"]
    pred_gbr_k = max(0.0, float(gbr.predict(X_in)[0]) * scale_factor)
    pred_ridge_k = max(0.0, float(ridge.predict(X_in)[0]) * scale_factor)
    pred_k = max(0.0, 0.7 * pred_gbr_k + 0.3 * pred_ridge_k)

    # Kẹp hệ số tăng trưởng trong vùng hợp lý [0.65x, 1.65x] so với doanh thu nền 30 ngày
    baseline_k = raw_daily_k * 30.0
    if baseline_k > 0:
        pred_k = min(baseline_k * 1.65, max(baseline_k * 0.65, pred_k))

    # Trích xuất mức độ ảnh hưởng các feature từ GradientBoostingRegressor
    importances = {}
    if hasattr(gbr, "feature_importances_"):
        for col, imp in zip(cols, gbr.feature_importances_):
            importances[col] = round(float(imp), 4)

    return {
        "predictedRevenueVnd": int(round(pred_k * 1000)),
        "gbrRevenueVnd": int(round(max(0.0, pred_gbr_k) * 1000)),
        "ridgeRevenueVnd": int(round(max(0.0, pred_ridge_k) * 1000)),
        "metrics": forecast_artifact.get("metrics", {}),
        "featureImportances": importances,
    }
