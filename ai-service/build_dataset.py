import html
import io
import os
import re
import requests
import numpy as np
import pandas as pd
from PIL import Image

from features import (
    extract_deep_embedding,
    extract_hsv_histogram_and_colors,
    strip_accents,
)

NODE_API_URL = os.getenv(
    "NODE_API_URL",
    "http://localhost:5000/api/products?category=all&page=1&limit=300",
)
DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
CSV_PATH = os.path.join(DATA_DIR, "cakes_dataset.csv")
EMB_PATH = os.path.join(DATA_DIR, "image_embeddings.npy")
COLOR_HIST_PATH = os.path.join(DATA_DIR, "color_histograms.npy")

os.makedirs(DATA_DIR, exist_ok=True)


def infer_flavor_and_size(name: str, category: str):
    raw_text = f"{name} {category}".lower()
    norm_text = strip_accents(raw_text)

    flavors = []
    rules = [
        (["bap", "corn"], "bắp kem phô mai"),
        (["socola", "choco", "cacao", "chocolate"], "socola"),
        (["dau tay", "dau", "strawberry", "berry"], "dâu tây"),
        (["matcha", "tra xanh", "green tea"], "matcha trà xanh"),
        (["cheese", "pho mai"], "cheese phô mai"),
        (["tiramisu", "ca phe", "coffee"], "tiramisu cà phê"),
        (["xoai", "mango"], "xoài mousse"),
        (["cam", "orange"], "cam tươi"),
        (["chanh day", "passion"], "chanh dây mousse"),
        (["sua chua", "yogurt"], "sữa chua"),
        (["dua", "coconut"], "dừa"),
        (["avocado"], "bơ"),
        (["mit"], "mít"),
        (["hat de", "pistachio", "hazelnut"], "hạt dẻ"),
        (["mut"], "mứt trái cây"),
        (["gelato"], "kem lạnh gelato"),
        (["mousse", "trai cay"], "mousse trái cây"),
        (["rau cau"], "rau câu"),
        (["red velvet", "velvet"], "red velvet"),
        (["oreo", "cookie", "quy", "nuong", "tart", "bong lan"], "bánh nướng bánh quy"),
    ]
    for keywords, label in rules:
        if any(re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", norm_text) for kw in keywords):
            flavors.append(label)

    # Phân biệt rõ "bơ" (avocado/butter) với "bò" (nhân bò)
    if re.search(r"(?<![a-zà-ỹ])bơ(?![a-zà-ỹ])", raw_text) and "bơ" not in flavors:
        flavors.append("bơ")

    if not flavors:
        flavors.append("kem tươi vani")

    size = "16cm, 20cm"
    if any(k in norm_text for k in ["mini", "tea break", "nho", "cupcake", "quy", "cookie", "tart"]):
        size = "14cm (mini)"
    elif any(k in norm_text for k in ["cuoi", "tang", "dai tiec"]):
        size = "2 tầng, 24cm"
    elif any(k in norm_text for k in ["lon", "24cm"]):
        size = "24cm"

    return ", ".join(dict.fromkeys(flavors)), size


def extract_features_from_url(img_url: str):
    try:
        res = requests.get(img_url, timeout=12, headers={"User-Agent": "Mozilla/5.0"})
        res.raise_for_status()
        img = Image.open(io.BytesIO(res.content))
        feat = extract_deep_embedding(img)
        color_hist, detected_colors = extract_hsv_histogram_and_colors(img)
        return feat, color_hist, detected_colors
    except Exception as e:
        print(f"  [Bỏ qua ảnh lỗi] {img_url}: {e}")
        return None, None, "trắng kem"


def load_source_products():
    print("1. Đang lấy danh sách bánh từ Backend Node.js...")
    try:
        res = requests.get(NODE_API_URL, timeout=15)
        res.raise_for_status()
        products = res.json().get("products", [])
        if products:
            print(f"-> Đã lấy được {len(products)} mẫu bánh từ Backend.")
            return products
    except requests.exceptions.RequestException:
        print(">> Backend chưa bật, thử đọc từ CSV hiện có để huấn luyện lại...")

    if os.path.exists(CSV_PATH):
        df_old = pd.read_csv(CSV_PATH).fillna("")
        products = df_old.to_dict(orient="records")
        print(f"-> Đã nạp {len(products)} mẫu bánh từ {CSV_PATH}.")
        return products

    print("[LỖI] Không có dữ liệu từ Backend hoặc CSV. Hãy bật Backend trước!")
    return []


def main():
    products = load_source_products()
    if not products:
        return

    rows = []
    embeddings = []
    color_hists = []

    for idx, p in enumerate(products, start=1):
        clean_name = html.unescape(str(p.get("name", ""))).strip()
        clean_cat_label = html.unescape(str(p.get("categoryLabel", "LH Bakery"))).strip()
        flavor, size = infer_flavor_and_size(clean_name, clean_cat_label)

        print(f"   [{idx}/{len(products)}] Train ResNet50 + HSV: {clean_name}")
        emb, chist, detected_colors = extract_features_from_url(p.get("image", ""))
        if emb is None or chist is None:
            continue

        embeddings.append(emb)
        color_hists.append(chist)

        rows.append({
            "id": p.get("id", ""),
            "name": clean_name,
            "category": p.get("category", "all"),
            "categoryLabel": clean_cat_label,
            "flavor": flavor,
            "color": detected_colors,
            "size": size,
            "priceNumber": p.get("priceNumber", 0),
            "priceText": p.get("priceText", "Liên hệ"),
            "stock": p.get("stock", 0),
            "isOutOfStock": p.get("isOutOfStock", False),
            "badge": p.get("badge", ""),
            "image": p.get("image", ""),
            "sourceUrl": p.get("sourceUrl", ""),
        })

    if not rows:
        print("[LỖI] Không trích xuất được mẫu bánh nào.")
        return

    df = pd.DataFrame(rows)
    df.to_csv(CSV_PATH, index=False, encoding="utf-8-sig")
    np.save(EMB_PATH, np.vstack(embeddings).astype(np.float32))
    np.save(COLOR_HIST_PATH, np.vstack(color_hists).astype(np.float32))

    print(f"\nHoàn tất train {len(rows)} mẫu bánh!")
    print(f"- CSV: {CSV_PATH}")
    print(f"- Deep Embeddings (ResNet50 TTA): {EMB_PATH} {np.vstack(embeddings).shape}")
    print(f"- HSV Color Histograms (Masked): {COLOR_HIST_PATH} {np.vstack(color_hists).shape}")


if __name__ == "__main__":
    main()
