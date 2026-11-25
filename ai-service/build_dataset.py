import io
import os
import requests
import numpy as np
import pandas as pd
from PIL import Image
import torch
from torchvision import models, transforms

NODE_API_URL = "http://localhost:5000/api/products?category=all&page=1&limit=200"
DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
CSV_PATH = os.path.join(DATA_DIR, "cakes_dataset.csv")
EMB_PATH = os.path.join(DATA_DIR, "image_embeddings.npy")
COLOR_HIST_PATH = os.path.join(DATA_DIR, "color_histograms.npy")

os.makedirs(DATA_DIR, exist_ok=True)

weights = models.MobileNet_V2_Weights.DEFAULT
model = models.mobilenet_v2(weights=weights)
model.classifier = torch.nn.Identity()
model.eval()

preprocess = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def extract_hsv_histogram_and_colors(pil_img: Image.Image):
    """Trích xuất vector màu HSV (lọc nền trắng) và suy luận tên màu thật của chiếc bánh."""
    small = pil_img.resize((128, 128)).convert("HSV")
    hsv = np.array(small, dtype=np.float32)

    # Cắt vùng trung tâm (bỏ viền nền) để tập trung vào chiếc bánh
    center = hsv[16:112, 16:112, :]
    h = center[:, :, 0] * (360.0 / 255.0)  # 0..360
    s = center[:, :, 1] / 255.0            # 0..1
    v = center[:, :, 2] / 255.0            # 0..1

    # Tạo histogram 3D thu gọn (12 Hue x 3 Sat x 3 Val = 108 chiều)
    h_bins = np.clip((h / 30.0).astype(int), 0, 11)
    s_bins = np.clip((s * 3.0).astype(int), 0, 2)
    v_bins = np.clip((v * 3.0).astype(int), 0, 2)
    flat_idx = h_bins * 9 + s_bins * 3 + v_bins
    hist = np.bincount(flat_idx.ravel(), minlength=108).astype(np.float32)
    norm = np.linalg.norm(hist)
    if norm > 0:
        hist /= norm

    # Nhận diện tên màu chủ đạo thực tế trên bánh (bỏ qua pixel nền trắng/xám quá nhạt)
    colored_mask = (s > 0.18) & (v > 0.15)
    detected_colors = []
    total_colored = int(np.sum(colored_mask))

    if total_colored < 400:
        detected_colors.append("trắng kem")
    else:
        hc = h[colored_mask]
        sc = s[colored_mask]
        vc = v[colored_mask]

        ratios = {
            "đỏ": np.mean(((hc <= 12) | (hc >= 345)) & (sc > 0.45) & (vc < 0.85)),
            "hồng": np.mean((((hc >= 305) & (hc < 345)) | (((hc <= 15) | (hc >= 345)) & (vc >= 0.72) & (sc <= 0.65)))),
            "vàng": np.mean((hc >= 38) & (hc <= 68) & (vc > 0.55)),
            "nâu": np.mean((hc >= 12) & (hc < 42) & (vc <= 0.62)),
            "xanh": np.mean((hc >= 70) & (hc <= 250)),
            "tím": np.mean((hc > 250) & (hc < 305)),
        }

        for color_name, ratio in sorted(ratios.items(), key=lambda x: x[1], reverse=True):
            if ratio >= 0.12:
                detected_colors.append(color_name)

        # Kiểm tra thêm phần kem trắng chiếm diện tích lớn
        white_ratio = float(np.mean((s <= 0.18) & (v >= 0.78)))
        if white_ratio >= 0.35 and "trắng kem" not in detected_colors:
            detected_colors.append("trắng kem")

    if not detected_colors:
        detected_colors.append("trắng kem")

    return hist, ", ".join(detected_colors[:3])


def infer_flavor_and_size(name: str, category: str):
    text = f"{name} {category}".lower()

    flavors = []
    if any(k in text for k in ["bắp", "corn"]): flavors.append("bắp kem phô mai")
    if any(k in text for k in ["socola", "choco", "cacao"]): flavors.append("socola")
    if any(k in text for k in ["dâu", "strawberry", "berry"]): flavors.append("dâu tây")
    if any(k in text for k in ["matcha", "trà xanh"]): flavors.append("matcha trà xanh")
    if any(k in text for k in ["cheese", "phô mai"]): flavors.append("cheese phô mai")
    if any(k in text for k in ["tiramisu", "cà phê", "coffee"]): flavors.append("tiramisu cà phê")
    if any(k in text for k in ["mousse", "chanh dây", "xoài", "trái cây"]): flavors.append("mousse trái cây")
    if any(k in text for k in ["rau câu"]): flavors.append("rau câu")
    if any(k in text for k in ["quy", "cookie", "nướng", "tart", "bông lan"]): flavors.append("bánh nướng bánh quy")
    if not flavors:
        flavors.append("kem tươi vani")

    size = "16cm, 20cm"
    if any(k in text for k in ["mini", "tea break", "nhỏ", "cupcake", "quy", "cookie"]):
        size = "14cm (mini)"
    elif any(k in text for k in ["cưới", "tầng", "đại tiệc"]):
        size = "2 tầng, 24cm"
    elif any(k in text for k in ["lớn", "24cm"]):
        size = "24cm"

    return ", ".join(flavors), size


def extract_features_from_url(img_url: str):
    try:
        res = requests.get(img_url, timeout=10, headers={"User-Agent": "Mozilla/5.0"})
        res.raise_for_status()
        img = Image.open(io.BytesIO(res.content)).convert("RGB")

        tensor = preprocess(img).unsqueeze(0)
        with torch.no_grad():
            feat = model(tensor).squeeze().numpy()
        norm = np.linalg.norm(feat)
        if norm > 0:
            feat /= norm

        color_hist, detected_colors = extract_hsv_histogram_and_colors(img)
        return feat.astype(np.float32), color_hist.astype(np.float32), detected_colors
    except Exception as e:
        print(f"  [Bỏ qua ảnh lỗi] {img_url}: {e}")
        return np.zeros(1280, dtype=np.float32), np.zeros(108, dtype=np.float32), "trắng kem"


def main():
    print("1. Đang lấy danh sách bánh từ Backend Node.js...")
    res = requests.get(NODE_API_URL, timeout=30)
    res.raise_for_status()
    products = res.json().get("products", [])
    print(f"-> Đã lấy được {len(products)} mẫu bánh.")

    rows = []
    embeddings = []
    color_hists = []

    for idx, p in enumerate(products, start=1):
        name = p.get("name", "")
        cat_label = p.get("categoryLabel", "LH Bakery")
        flavor, size = infer_flavor_and_size(name, cat_label)

        print(f"   [{idx}/{len(products)}] Train ảnh + màu thật: {name}")
        emb, c_hist, real_colors = extract_features_from_url(p.get("image", ""))
        embeddings.append(emb)
        color_hists.append(c_hist)

        rows.append({
            "id": p.get("id", ""),
            "name": name,
            "category": p.get("category", "all"),
            "categoryLabel": cat_label,
            "flavor": flavor,
            "color": real_colors,
            "size": size,
            "priceNumber": p.get("priceNumber", 0),
            "priceText": p.get("priceText", "Liên hệ"),
            "stock": p.get("stock", 0),
            "isOutOfStock": p.get("isOutOfStock", False),
            "badge": p.get("badge", ""),
            "image": p.get("image", ""),
            "sourceUrl": p.get("sourceUrl", ""),
        })

    df = pd.DataFrame(rows)
    df.to_csv(CSV_PATH, index=False, encoding="utf-8-sig")
    np.save(EMB_PATH, np.vstack(embeddings))
    np.save(COLOR_HIST_PATH, np.vstack(color_hists))
    print(f"\nHoàn tất! Đã tạo CSV ({len(df)} bánh) + Vector ảnh + Vector màu thật.")


if __name__ == "__main__":
    main()