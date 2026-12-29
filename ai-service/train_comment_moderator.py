import json
import os
import re
import html
import unicodedata
import joblib
import requests
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
os.makedirs(DATA_DIR, exist_ok=True)

DATASET_CSV = os.path.join(DATA_DIR, "comment_moderation_dataset.csv")
MODEL_PATH = os.path.join(DATA_DIR, "comment_moderator.joblib")
LEXICON_PATH = os.path.join(DATA_DIR, "moderation_lexicon.json")

LDNOOBW_EN_URL = "https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/en"
VN_OFFENSIVE_URL = "https://raw.githubusercontent.com/blue-eyes-vn/vietnamese-offensive-words/main/vn_offensive_words.txt"
VIHSD_ROWS_URL = "https://datasets-server.huggingface.co/rows"


def normalize_text(text: str) -> str:
    s = html.unescape(str(text or "")).lower().strip()
    # Chuẩn hóa ký tự lách luật phổ biến (leetspeak)
    s = (
        s.replace("@", "a")
        .replace("4", "a")
        .replace("3", "e")
        .replace("1", "i")
        .replace("0", "o")
        .replace("$", "s")
    )
    s = re.sub(r"\s+", " ", s)
    return s


def strip_accents(text: str) -> str:
    s = normalize_text(text).replace("đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", s).strip()


def fetch_profanity_lexicons():
    en_words = []
    vn_words = []

    try:
        res_en = requests.get(LDNOOBW_EN_URL, timeout=15)
        if res_en.ok:
            en_words = [
                w.strip().lower()
                for w in res_en.text.splitlines()
                if w.strip() and not w.strip().startswith("#")
            ]
            print(f"-> Tải được {len(en_words)} từ tục tĩu tiếng Anh (LDNOOBW).")
    except Exception as e:
        print(f"[Cảnh báo] Không tải được LDNOOBW EN: {e}")

    try:
        res_vn = requests.get(VN_OFFENSIVE_URL, timeout=15)
        if res_vn.ok:
            vn_words = [
                w.strip().lower()
                for w in res_vn.text.splitlines()
                if w.strip()
                and not w.strip().startswith("#")
                and any(c.isalnum() for c in w.strip())
            ]
            print(f"-> Tải được {len(vn_words)} từ/biến thể tục tĩu tiếng Việt.")
    except Exception as e:
        print(f"[Cảnh báo] Không tải được VN offensive words: {e}")

    # Bổ sung thêm các biến thể viết tắt / lách luật thực tế hay gặp
    extra_vn = [
        "vcl", "vl", "dm", "đm", "đmm", "dmm", "vkl", "cc", "clm", "cmm",
        "đéo", "deo", "đụ", "du ma", "đụ má", "địt", "dit", "lồn", "lon",
        "cặc", "cac", "buồi", "buoi", "ngu vl", "ngu vcl", "óc chó", "oc cho",
        "chó đẻ", "cho de", "khốn nạn", "khon nan", "mất dạy", "mat day",
        "rác rưởi", "rac ruoi", "lừa đảo", "lua dao", "bố láo", "bo lao",
        "đồ ngu", "do ngu", "xàm l", "xam lol", "vãi l", "vai lon",
    ]
    extra_en = [
        "fuck", "fucking", "fucker", "shit", "bullshit", "bitch", "asshole",
        "bastard", "dick", "pussy", "cunt", "motherfucker", "wtf", "stfu",
        "idiot", "moron", "dumbass", "trash", "scam", "garbage", "sucks",
    ]

    en_set = sorted(set(en_words + extra_en))
    vn_set = sorted(set(vn_words + extra_vn))
    return vn_set, en_set


def fetch_vihsd_samples(max_per_class=600):
    clean_rows = []
    toxic_rows = []
    offset = 0
    while (len(clean_rows) < max_per_class or len(toxic_rows) < max_per_class) and offset < 5000:
        try:
            r = requests.get(
                VIHSD_ROWS_URL,
                params={
                    "dataset": "visolex/ViHSD",
                    "config": "default",
                    "split": "train",
                    "offset": offset,
                    "length": 100,
                },
                timeout=12,
            )
            if not r.ok:
                break
            rows = r.json().get("rows", [])
            if not rows:
                break
            for item in rows:
                row = item.get("row", {})
                text = str(row.get("free_text") or row.get("text") or "").strip()
                label_id = row.get("label_id")
                if not text or len(text) < 4:
                    continue
                if label_id == 0 and len(clean_rows) < max_per_class:
                    clean_rows.append((text, "CLEAN"))
                elif label_id in (1, 2) and len(toxic_rows) < max_per_class:
                    toxic_rows.append((text, "TOXIC"))
            offset += 100
        except Exception:
            break

    print(f"-> Lấy từ ViHSD: {len(clean_rows)} CLEAN, {len(toxic_rows)} TOXIC.")
    return clean_rows + toxic_rows


def build_training_dataset(vn_words, en_words):
    samples = []

    # 1. Dữ liệu thực tế từ ViHSD
    samples.extend(fetch_vihsd_samples(max_per_class=600))

    # 2. Mẫu bình luận sạch chuyên ngành tiệm bánh (Tiếng Việt + Tiếng Anh)
    clean_bakery = [
        "Bánh kem rất ngon, cốt bánh mềm ẩm, kem tươi béo nhẹ không bị ngán.",
        "Giao hàng nhanh, bánh đóng hộp cẩn thận còn nguyên vẹn, shop nhiệt tình.",
        "Bánh bắp thơm ngậy, cả nhà mình ai cũng khen ngon, sẽ ủng hộ tiếp!",
        "Tiramisu vị cà phê đậm đà, ngọt vừa phải, rất đáng tiền.",
        "Đặt bánh sinh nhật tặng mẹ, shop viết chữ đẹp lắm, giao đúng giờ.",
        "Cheese cake mềm mịn, tan trong miệng, lần sau sẽ đặt size lớn hơn.",
        "Hộp bánh đẹp, tặng kèm nến và dao cắt đầy đủ, rất chu đáo.",
        "Bánh hơi ngọt một xíu với khẩu vị mình nhưng cốt bánh rất thơm.",
        "Mousse chanh dây chua ngọt thanh mát, ăn mùa hè cực kỳ hợp.",
        "Nhân viên tư vấn dễ thương, giá cả hợp lý so với chất lượng bánh.",
        "Bánh rau câu giòn mát, trang trí hoa nổi nhìn rất bắt mắt.",
        "Đặt bánh gấp trong 2 tiếng mà shop vẫn giao kịp, cảm ơn tiệm nhiều.",
        "Delicious cake! Fresh cream and soft sponge, arrived right on time.",
        "Loved the chocolate flavor, not too sweet and looks super pretty.",
        "Great birthday cake for my sister, neat packaging and polite delivery.",
        "Very tasty cheese cake, will definitely order from LH Bakery again.",
        "Nice texture and friendly customer service, highly recommended!",
        "The matcha cream is balanced and fragrant, worth every penny.",
        "Bánh đẹp y hình, kem mịn, không bị chảy dù giao buổi trưa.",
        "Mỗi lần sinh nhật người thân là nhà mình đều đặt bánh bên này.",
    ]
    clean_prefixes = ["", "Mọi người ơi, ", "Cá nhân mình thấy ", "Shop ơi ", "Review thật: ", "Lần đầu mua: ", "Đặt cho sinh nhật: ", "Feedback: "]
    clean_suffixes = ["", " 5 sao!", " Sẽ quay lại!", " Quá ổn luôn.", " Highly recommend!", " Rất ưng ý."]
    for pref in clean_prefixes:
        for suf in clean_suffixes:
            for txt in clean_bakery:
                samples.append((f"{pref}{txt}{suf}".strip(), "CLEAN"))

    # 3. Sinh mẫu TOXIC từ bộ từ điển tiếng Việt & tiếng Anh thực tế (bao gồm có dấu & không dấu)
    vn_templates = [
        "Bánh ăn như {w}, làm ăn mất uy tín",
        "Shop bán hàng {w} thật sự, đừng ai mua",
        "Giao hàng chậm {w}, bực cả mình",
        "Cái tiệm {w} này làm bánh dở tệ",
        "{w} tụi bây bán bánh kiểu gì vậy",
        "Đặt bánh mà nhận về cái thứ {w}",
    ]
    en_templates = [
        "This cake tastes like {w}, total waste of money",
        "What a {w} bakery, terrible service",
        "You guys are {w}, worst order ever",
        "{w} this shop, never buying again",
        "The delivery guy was {w} and rude",
    ]

    for w in vn_words:
        if len(w) < 2:
            continue
        samples.append((w, "TOXIC"))
        samples.append((strip_accents(w), "TOXIC"))
        for tpl in vn_templates[:2]:
            samples.append((tpl.format(w=w), "TOXIC"))
            samples.append((strip_accents(tpl.format(w=w)), "TOXIC"))

    for w in en_words:
        if len(w) < 3:
            continue
        samples.append((w, "TOXIC"))
        for tpl in en_templates[:2]:
            samples.append((tpl.format(w=w), "TOXIC"))

    # 4. Dữ liệu SPAM / Quảng cáo / Lừa đảo / Rác (Tiếng Việt + Tiếng Anh)
    spam_samples = [
        "Vay tiền nhanh lãi suất 0% giải ngân trong 5 phút liên hệ zalo 0987654321",
        "Nhấn vào link http://bit.ly/nhan-qua-free để nhận ngay 500k miễn phí",
        "Tuyển cộng tác viên làm việc tại nhà thu nhập 500k-2 triệu mỗi ngày inbox ngay",
        "Nhà cái uy tín nạp 100k tặng 200k nổ hũ cực lớn đăng ký tại https://casino-vip.xyz",
        "Bán sim số đẹp giá rẻ toàn quốc liên hệ telegram @simgiare888",
        "Cần bán đất nền giá rẻ sổ đỏ trao tay chiết khấu 30% gọi ngay 0912345678",
        "Tăng like follow facebook tiktok giá siêu rẻ uy tín bảo hành trọn đời",
        "Shop kia bán bánh rẻ hơn nhiều vào https://fake-shop.com mà mua nhé mọi người",
        "aaaaaaaaaaaaaaa bbbbbbbbbbbbbbb cccccccccccccccccc",
        "1234567890 spam test test test test test test",
        "FREE IPHONE 16 PRO MAX CLICK HERE NOW http://scam-prize.net/claim",
        "Earn $500 daily working from home! Message WhatsApp +1234567890",
        "Buy cheap followers and crypto signals at t.me/cryptosignals99",
        "Check out my promo link https://promo-bonus.co for instant cash!",
        "Win big at online poker & slots, 200% welcome bonus today only!",
        "Inbox zalo 0333444555 để nhận mã thẻ cào miễn phí 100%",
        "Chuyên cung cấp phần mềm hack game bài đổi thưởng uy tín 100%",
        "Giảm cân cấp tốc không cần ăn kiêng cam kết giảm 5kg sau 1 tuần inbox",
    ]
    spam_domains = ["bit.ly/qua-free", "casino-vip.xyz", "km-hot.net", "t.me/keovip88", "promo-gift.co", "vaynhanh24h.vn", "simso999.com", "hackgame.vip", "shope-fake.top", "crypto-airdrop.io"]
    spam_phones = ["0987654321", "0912345678", "0333444555", "0778899001", "0868123456"]
    spam_prefixes = ["HOT!! ", "Cơ hội: ", "Khẩn cấp: ", "Inbox ngay: ", "Quảng cáo: ", "Click ngay: ", ""]
    for pref in spam_prefixes:
        for dom in spam_domains:
            for s in spam_samples[:10]:
                samples.append((f"{pref}{s} xem tại https://{dom}".strip(), "SPAM"))
        for ph in spam_phones:
            for s in spam_samples:
                samples.append((f"{pref}{s} LH {ph}".strip(), "SPAM"))
    for s in spam_samples:
        samples.append((s, "SPAM"))

    df = pd.DataFrame(samples, columns=["text", "label"]).drop_duplicates().dropna()
    df = df.sample(frac=1.0, random_state=42).reset_index(drop=True)
    return df, vn_words, en_words


def train_and_save():
    vn_words, en_words = fetch_profanity_lexicons()
    df, vn_words, en_words = build_training_dataset(vn_words, en_words)

    df.to_csv(DATASET_CSV, index=False, encoding="utf-8-sig")
    print(f"-> Đã lưu dataset kiểm duyệt ({len(df)} mẫu): {DATASET_CSV}")
    print(df["label"].value_counts().to_string())

    X = df["text"].apply(strip_accents)
    y = df["label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    pipeline = Pipeline([
        (
            "features",
            FeatureUnion([
                ("word", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)),
                ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=3, sublinear_tf=True)),
            ]),
        ),
        ("clf", LogisticRegression(max_iter=1000, C=3.0, class_weight="balanced")),
    ])

    pipeline.fit(X_train, y_train)
    preds = pipeline.predict(X_test)
    acc = accuracy_score(y_test, preds)
    print(f"\nĐộ chính xác tập kiểm thử (Test Accuracy): {acc * 100:.2f}%")
    print(classification_report(y_test, preds))

    # Huấn luyện lại trên toàn bộ dataset trước khi lưu
    pipeline.fit(X, y)
    joblib.dump(pipeline, MODEL_PATH)

    # Lưu bộ từ điển sạch để kết hợp kiểm tra từ khóa chính xác
    lexicon_data = {
        "vn_accented": sorted(set(w.strip().lower() for w in vn_words if len(w.strip()) >= 2)),
        "vn": sorted(set(strip_accents(w) for w in vn_words if len(w.strip()) >= 2)),
        "en": sorted(set(w.strip().lower() for w in en_words if len(w.strip()) >= 3)),
    }
    with open(LEXICON_PATH, "w", encoding="utf-8") as f:
        json.dump(lexicon_data, f, ensure_ascii=False, indent=2)

    print(f"-> Đã lưu mô hình AI lọc bình luận: {MODEL_PATH}")
    print(f"-> Đã lưu bộ từ điển VN/EN: {LEXICON_PATH}")


if __name__ == "__main__":
    train_and_save()
