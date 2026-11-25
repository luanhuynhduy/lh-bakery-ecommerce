import io
import os
from typing import Optional
from urllib.parse import quote_plus
import numpy as np
import pandas as pd
from PIL import Image
import torch
from torchvision import models, transforms
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
CSV_PATH = os.path.join(DATA_DIR, "cakes_dataset.csv")
EMB_PATH = os.path.join(DATA_DIR, "image_embeddings.npy")
COLOR_HIST_PATH = os.path.join(DATA_DIR, "color_histograms.npy")

app = FastAPI(title="LH Bakery Multimodal AI Recommender")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

weights = models.MobileNet_V2_Weights.DEFAULT
img_model = models.mobilenet_v2(weights=weights)
img_model.classifier = torch.nn.Identity()
img_model.eval()

preprocess = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])

df_cakes = None
image_embeddings = None
color_histograms = None

# TF-IDF tách biệt cho từng trường để không bị lấn át điểm
vec_name = None
mat_name = None
vec_flavor = None
mat_flavor = None


def load_artifacts():
    global df_cakes, image_embeddings, color_histograms, vec_name, mat_name, vec_flavor, mat_flavor
    if not os.path.exists(CSV_PATH) or not os.path.exists(EMB_PATH) or not os.path.exists(COLOR_HIST_PATH):
        print("CẢNH BÁO: Chưa có dữ liệu train mới. Hãy chạy `python build_dataset.py`!")
        return

    df_cakes = pd.read_csv(CSV_PATH).fillna("")
    image_embeddings = np.load(EMB_PATH)
    color_histograms = np.load(COLOR_HIST_PATH)

    name_corpus = (df_cakes["name"].astype(str) + " " + df_cakes["categoryLabel"].astype(str)).str.lower()
    flavor_corpus = (df_cakes["flavor"].astype(str) + " " + df_cakes["categoryLabel"].astype(str)).str.lower()

    vec_name = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
    mat_name = vec_name.fit_transform(name_corpus)

    vec_flavor = TfidfVectorizer(ngram_range=(1, 2))
    mat_flavor = vec_flavor.fit_transform(flavor_corpus)
    print(f"AI Multimodal đã nạp {len(df_cakes)} mẫu bánh (Ảnh + Màu HSV + TF-IDF tách trường).")


load_artifacts()


def extract_query_image_features(pil_img: Image.Image):
    tensor = preprocess(pil_img).unsqueeze(0)
    with torch.no_grad():
        feat = img_model(tensor).squeeze().numpy()
    norm = np.linalg.norm(feat)
    if norm > 0:
        feat /= norm

    small = pil_img.resize((128, 128)).convert("HSV")
    hsv = np.array(small, dtype=np.float32)
    center = hsv[16:112, 16:112, :]
    h = center[:, :, 0] * (360.0 / 255.0)
    s = center[:, :, 1] / 255.0
    v = center[:, :, 2] / 255.0

    h_bins = np.clip((h / 30.0).astype(int), 0, 11)
    s_bins = np.clip((s * 3.0).astype(int), 0, 2)
    v_bins = np.clip((v * 3.0).astype(int), 0, 2)
    flat_idx = h_bins * 9 + s_bins * 3 + v_bins
    hist = np.bincount(flat_idx.ravel(), minlength=108).astype(np.float32)
    h_norm = np.linalg.norm(hist)
    if h_norm > 0:
        hist /= h_norm

    return feat, hist


def build_google_fallback(query_text: str):
    clean_q = query_text.strip() or "bánh kem sinh nhật đẹp"
    encoded = quote_plus(clean_q)
    return {
        "suggestedName": clean_q,
        "googleSearchUrl": f"https://www.google.com/search?q={encoded}",
        "googleImagesUrl": f"https://www.google.com/search?tbm=isch&q={encoded}",
    }


def row_to_product(row, score: float):
    return {
        "id": str(row["id"]),
        "name": str(row["name"]),
        "category": str(row["category"]),
        "categoryLabel": str(row["categoryLabel"]),
        "flavor": str(row["flavor"]),
        "color": str(row["color"]),
        "size": str(row["size"]),
        "priceNumber": int(row["priceNumber"]) if str(row["priceNumber"]).isdigit() else 0,
        "priceText": str(row["priceText"]),
        "stock": int(row["stock"]) if str(row["stock"]).isdigit() else 0,
        "isOutOfStock": bool(row["isOutOfStock"]),
        "badge": str(row["badge"]),
        "image": str(row["image"]),
        "sourceUrl": str(row["sourceUrl"]),
        "matchPercent": round(min(99.9, max(0.0, float(score) * 100)), 1),
    }


@app.get("/api/ai/health")
def health():
    return {"status": "OK", "loadedCakes": 0 if df_cakes is None else len(df_cakes)}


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

    clean_name = name.strip().lower()
    clean_flavor = flavor.strip().lower()
    clean_color = color.strip().lower()
    clean_size = size.strip().lower()

    has_image = file is not None and bool(file.filename)
    has_text = any([clean_name, clean_flavor, clean_color, clean_size])

    if not has_image and not has_text:
        raise HTTPException(status_code=400, detail="Vui lòng tải ảnh bánh hoặc nhập ít nhất 1 tiêu chí mô tả.")

    n = len(df_cakes)

    # 1. Tính điểm hình ảnh (nếu có tải ảnh)
    img_scores = np.zeros(n, dtype=np.float32)
    if has_image:
        content = await file.read()
        try:
            pil_img = Image.open(io.BytesIO(content)).convert("RGB")
        except Exception:
            raise HTTPException(status_code=400, detail="File tải lên không phải hình ảnh hợp lệ.")

        q_emb, q_hist = extract_query_image_features(pil_img)
        sim_deep = np.clip(np.dot(image_embeddings, q_emb), 0.0, 1.0)
        sim_color = np.clip(np.dot(color_histograms, q_hist), 0.0, 1.0)
        img_scores = 0.65 * sim_deep + 0.35 * sim_color

    # 2. Tính điểm mô tả theo từng trường độc lập (xử lý tốt khi nhập thiếu dữ kiện)
    text_scores = np.zeros(n, dtype=np.float32)
    total_text_weight = 0.0

    if clean_name:
        w = 0.40
        q_n = vec_name.transform([clean_name])
        s_n = cosine_similarity(q_n, mat_name).flatten()
        # Cộng thưởng nhẹ nếu tên bánh chứa đúng từ khóa
        exact_bonus = df_cakes["name"].str.lower().str.contains(clean_name, regex=False).astype(np.float32).values * 0.25
        text_scores += w * np.clip(s_n + exact_bonus, 0.0, 1.0)
        total_text_weight += w

    if clean_flavor:
        w = 0.30
        q_f = vec_flavor.transform([clean_flavor])
        s_f = cosine_similarity(q_f, mat_flavor).flatten()
        text_scores += w * np.clip(s_f, 0.0, 1.0)
        total_text_weight += w

    if clean_color:
        w = 0.20
        color_key = clean_color.split()[0]  # "hồng", "đỏ", "trắng", "vàng", "xanh", "nâu", "tím"
        s_c = df_cakes["color"].str.lower().str.contains(color_key, regex=False).astype(np.float32).values
        text_scores += w * s_c
        total_text_weight += w

    if clean_size:
        w = 0.10
        size_key = clean_size.split()[0]  # "14cm", "16cm", "20cm", "24cm", "2"
        s_s = df_cakes["size"].str.lower().str.contains(size_key, regex=False).astype(np.float32).values
        text_scores += w * s_s
        total_text_weight += w

    if total_text_weight > 0:
        text_scores = text_scores / total_text_weight

    # 3. Hợp nhất điểm (Ảnh + Mô tả hoặc chỉ 1 trong 2)
    if has_image and has_text:
        final_scores = 0.55 * img_scores + 0.45 * text_scores
        threshold = 0.48
    elif has_image:
        final_scores = img_scores
        threshold = 0.55
    else:
        final_scores = text_scores
        threshold = 0.45

    top_indices = np.argsort(final_scores)[::-1][:8]
    best_score = float(final_scores[top_indices[0]]) if len(top_indices) > 0 else 0.0
    has_good_match = best_score >= threshold

    recommendations = []
    for idx in top_indices:
        sc = float(final_scores[idx])
        if sc >= 0.15:
            recommendations.append(row_to_product(df_cakes.iloc[idx], sc))

    # Gợi ý Google nếu không có mẫu đủ khớp
    fallback = None
    if not has_good_match:
        parts = [p for p in [name.strip(), flavor.strip(), color.strip(), size.strip()] if p]
        fallback_query = f"bánh {' '.join(parts)}" if parts else (
            f"bánh kem {df_cakes.iloc[top_indices[0]]['flavor']} màu {df_cakes.iloc[top_indices[0]]['color']}"
            if len(top_indices) > 0 else "bánh kem sinh nhật đẹp"
        )
        fallback = build_google_fallback(fallback_query)

    return {
        "hasGoodMatch": has_good_match,
        "bestMatchPercent": round(best_score * 100, 1),
        "recommendations": recommendations,
        "googleFallback": fallback,
    }

class ChatRequest(BaseModel):
    message: str


# Bộ tri thức nội bộ LH Bakery (chỉ trả lời trong phạm vi tiệm bánh)
LH_KNOWLEDGE_BASE = [
    {
        "keywords": ["xin chào", "chào", "hello", "hi", "alo", "shop ơi", "ad ơi"],
        "reply": "Xin chào! Mình là trợ lý tư vấn của LH Bakery. Bạn cần tìm mẫu bánh, hỏi giá, đặt bánh thiết kế hay xem phí giao hàng ạ?",
    },
    {
        "keywords": ["địa chỉ", "ở đâu", "chủ shop", "liên hệ", "số điện thoại", "sđt", "zalo", "facebook", "instagram", "giới thiệu", "thành lập"],
        "reply": (
            "Thông tin LH Bakery:\n"
            "• Chủ sở hữu: Huỳnh Duy Luân (thành lập năm 2026)\n"
            "• Địa chỉ: Phường Phú Lợi, TP. Hồ Chí Minh\n"
            "• Hotline / Zalo: 0395566131\n"
            "• Bạn có thể xem thêm link Facebook/Instagram tại mục Giới thiệu trên thanh menu."
        ),
    },
    {
        "keywords": ["ship", "giao hàng", "vận chuyển", "phí ship", "khu vực", "thủ dầu một", "thuận an", "tân uyên", "củ chi", "hcm", "tphcm", "xa"],
        "reply": (
            "Chính sách giao hàng tại LH Bakery:\n"
            "• Miễn phí vận chuyển (0 ₫): Thủ Dầu Một, Thuận An, Tân Uyên, Củ Chi.\n"
            "• TP. Hồ Chí Minh (các quận/huyện khác): 30.000 ₫.\n"
            "• Khu vực xa hơn: Hiện tiệm chưa nhận đơn để tránh hư hại bánh trong quá trình vận chuyển."
        ),
    },
    {
        "keywords": ["thanh toán", "chuyển khoản", "ngân hàng", "stk", "số tài khoản", "techcombank", "cod", "tiền mặt", "qr"],
        "reply": (
            "Phương thức thanh toán tại LH Bakery:\n"
            "• Chuyển khoản ngân hàng: Techcombank — STK 7722227722 — Chủ TK: HUYNH DUY LUAN (có mã VietQR ở trang Thanh toán).\n"
            "• Thanh toán khi nhận hàng (COD): Phụ thu 15.000 ₫ phí thu hộ.\n"
            "• Riêng bánh thiết kế (Custom): Gửi yêu cầu trước và chờ chủ shop phản hồi xác nhận giá."
        ),
    },
    {
        "keywords": ["custom", "thiết kế", "theo yêu cầu", "tự thiết kế", "vẽ bánh", "đặt riêng", "ghi chữ", "tải ảnh"],
        "reply": (
            "Bạn có thể vào mục Thiết kế bánh trên thanh menu để tải ảnh mẫu lên, chọn kích thước (14cm–2 tầng), loại bánh, màu sắc, dòng chữ ghi trên mặt bánh và nhập mức giá mong muốn. Sau khi gửi đơn, chủ shop sẽ phản hồi qua mục Thông báo."
        ),
    },
    {
        "keywords": ["voucher", "mã giảm giá", "khuyến mãi", "minigame", "vòng quay", "bốc thăm", "quà"],
        "reply": (
            "Bạn có thể săn Voucher (20k, 50k, 100k, Freeship) tại mục Minigame với 2 trò chơi Bốc thăm may mắn và Vòng quay may mắn (1 tiếng chơi 1 lần). Voucher trúng thưởng sẽ hiển thị trong mục Tài khoản."
        ),
    },
    {
        "keywords": ["hạng", "thành viên", "vàng", "bạc", "đồng", "tiềm năng", "tài khoản", "lịch sử"],
        "reply": (
            "Phân loại khách hàng tại LH Bakery:\n"
            "• Khách hàng mới: 0 đơn\n"
            "• Khách hàng tiềm năng: từ 1 đơn\n"
            "• Hạng Đồng: trên 5 đơn\n"
            "• Hạng Bạc: trên 10 đơn\n"
            "• Hạng Vàng: trên 20 đơn\n"
            "Bạn có thể xem hạng và lịch sử đơn tại mục Tài khoản."
        ),
    },
]

BAKERY_DOMAIN_HINTS = [
    "bánh", "kem", "bắp", "dâu", "socola", "choco", "matcha", "trà xanh", "tiramisu",
    "mousse", "cheese", "phô mai", "rau câu", "sinh nhật", "cưới", "mini", "tea break",
    "giá", "bao nhiêu", "mua", "đặt", "còn hàng", "hết hàng", "tư vấn", "gợi ý",
    "ngọt", "vị", "màu", "kích thước", "size", "cm", "tầng", "lh bakery", "tiệm", "shop",
]


@app.post("/api/ai/chat")
def bakery_chatbot(payload: ChatRequest):
    raw_msg = (payload.message or "").strip()
    if not raw_msg:
        raise HTTPException(status_code=400, detail="Vui lòng nhập nội dung câu hỏi.")

    msg = raw_msg.lower()

    # 1. Kiểm tra câu hỏi thuộc bộ tri thức LH Bakery
    for item in LH_KNOWLEDGE_BASE:
        if any(kw in msg for kw in item["keywords"]):
            return {"reply": item["reply"], "products": []}

    # 2. Kiểm tra có liên quan đến sản phẩm / tiệm bánh không
    is_bakery_related = any(h in msg for h in BAKERY_DOMAIN_HINTS)

    # Nếu liên quan đến bánh hoặc tìm sản phẩm -> đối chiếu kho bánh CSV
    if df_cakes is not None and vec_name is not None and vec_flavor is not None:
        q_n = vec_name.transform([msg])
        s_n = cosine_similarity(q_n, mat_name).flatten()
        q_f = vec_flavor.transform([msg])
        s_f = cosine_similarity(q_f, mat_flavor).flatten()

        scores = 0.55 * s_n + 0.45 * s_f
        top_idx = np.argsort(scores)[::-1][:3]
        best_score = float(scores[top_idx[0]]) if len(top_idx) > 0 else 0.0

        if best_score >= 0.22 or (is_bakery_related and best_score >= 0.10):
            matched_products = [
                row_to_product(df_cakes.iloc[i], float(scores[i]))
                for i in top_idx
                if float(scores[i]) >= 0.10
            ]
            if matched_products:
                lines = [
                    f"• {p['name']} — {p['priceText']} ({'Còn hàng' if not p['isOutOfStock'] else 'Hết hàng'})"
                    for p in matched_products
                ]
                reply = "Một số mẫu bánh phù hợp tại LH Bakery:\n" + "\n".join(lines) + "\nBạn có thể nhấn trực tiếp vào mẫu bên dưới để xem chi tiết."
                return {"reply": reply, "products": matched_products}

    # Nếu có nhắc đến bánh/shop nhưng không khớp cụ thể
    if is_bakery_related:
        return {
            "reply": (
                "LH Bakery hiện có các dòng bánh kem tươi, bánh bắp, Cheese Cake, Mousse, Tiramisu, "
                "bánh rau câu và nhận làm bánh thiết kế riêng. Bạn đang tìm bánh theo vị, màu sắc hay mức giá nào ạ?"
            ),
            "products": [],
        }

    # 3. Từ chối thẳng các câu hỏi ngoài lề
    return {
        "reply": (
            "Xin lỗi, mình chỉ là trợ lý tư vấn riêng của LH Bakery nên không hỗ trợ các câu hỏi ngoài lề. "
            "Bạn có thể hỏi mình về mẫu bánh, giá cả, đặt bánh thiết kế, giao hàng, thanh toán hoặc ưu đãi của tiệm nhé!"
        ),
        "products": [],
    }