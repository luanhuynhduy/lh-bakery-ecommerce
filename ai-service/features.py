import html
import re
import threading
import unicodedata
import numpy as np
from PIL import Image

# Khởi tạo lười (lazy-load) backbone ResNet50 với khóa luồng an toàn
_BACKBONE = None
_BACKBONE_LOCK = threading.Lock()
_NORM_TRANSFORM = None


def get_image_backbone():
    global _BACKBONE, _NORM_TRANSFORM
    if _BACKBONE is not None:
        return _BACKBONE
    with _BACKBONE_LOCK:
        if _BACKBONE is not None:
            return _BACKBONE
        import torch
        from torchvision import models, transforms

        weights = models.ResNet50_Weights.DEFAULT
        net = models.resnet50(weights=weights)
        net.fc = torch.nn.Identity()
        net.eval()
        _NORM_TRANSFORM = transforms.Compose([
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ])
        _BACKBONE = net
        return _BACKBONE


def to_clean_rgb(pil_img: Image.Image) -> Image.Image:
    """Chuyển ảnh PNG nền trong suốt sang nền trắng sạch thay vì nền đen."""
    if pil_img.mode in ("RGBA", "LA") or (pil_img.mode == "P" and "transparency" in pil_img.info):
        rgba = pil_img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        return Image.alpha_composite(bg, rgba).convert("RGB")
    return pil_img.convert("RGB")


def _crop_aspect_preserving(img: Image.Image, resize_short: int, crop_size: int = 224) -> Image.Image:
    w, h = img.size
    if w <= 0 or h <= 0:
        return img.resize((crop_size, crop_size))
    scale = resize_short / min(w, h)
    nw, nh = max(crop_size, int(round(w * scale))), max(crop_size, int(round(h * scale)))
    resized = img.resize((nw, nh), Image.Resampling.BILINEAR)
    left = (nw - crop_size) // 2
    top = (nh - crop_size) // 2
    return resized.crop((left, top, left + crop_size, top + crop_size))


def extract_deep_embedding(pil_img: Image.Image) -> np.ndarray:
    """Trích xuất embedding đa góc nhìn (CenterCrop + HFlip + ZoomCrop) giữ đúng tỷ lệ bánh."""
    import torch
    import torchvision.transforms.functional as TF

    net = get_image_backbone()
    rgb = to_clean_rgb(pil_img)
    view1 = _crop_aspect_preserving(rgb, 256, 224)
    view2 = TF.hflip(view1)
    view3 = _crop_aspect_preserving(rgb, 288, 224)

    batch = torch.stack([
        _NORM_TRANSFORM(view1),
        _NORM_TRANSFORM(view2),
        _NORM_TRANSFORM(view3),
    ])

    with torch.no_grad():
        feats = net(batch).numpy().astype(np.float32)

    # Chuẩn hóa từng view rồi lấy trung bình
    norms = np.linalg.norm(feats, axis=1, keepdims=True)
    norms = np.where(norms > 0, norms, 1.0)
    feats = feats / norms
    avg = np.mean(feats, axis=0)
    final_norm = np.linalg.norm(avg)
    if final_norm > 0:
        avg = avg / final_norm
    return avg.astype(np.float32)


def extract_hsv_histogram_and_colors(pil_img: Image.Image):
    """Trích xuất histogram màu HSV đã lọc nền trắng/xám và nhận diện tên màu thật của bánh."""
    rgb = to_clean_rgb(pil_img)
    small = rgb.resize((128, 128), Image.Resampling.BILINEAR).convert("HSV")
    hsv = np.array(small, dtype=np.float32)

    # Cắt vùng trung tâm (14..114) để tập trung vào chiếc bánh
    center = hsv[14:114, 14:114, :]
    h = center[:, :, 0] * (360.0 / 255.0)
    s = center[:, :, 1] / 255.0
    v = center[:, :, 2] / 255.0

    # Lọc bỏ nền trắng studio (s thấp, v cao) và nền đen (v rất thấp)
    fg_mask = (s > 0.14) & (v > 0.12) & ~((s < 0.18) & (v > 0.88))

    if np.sum(fg_mask) < 150:
        # Nếu bánh thuần trắng kem -> dùng vùng trung tâm trong cùng
        inner = hsv[32:96, 32:96, :]
        h_use = inner[:, :, 0] * (360.0 / 255.0)
        s_use = inner[:, :, 1] / 255.0
        v_use = inner[:, :, 2] / 255.0
    else:
        h_use = h[fg_mask]
        s_use = s[fg_mask]
        v_use = v[fg_mask]

    # Histogram 3D chi tiết hơn: 18 Hue x 4 Sat x 3 Val = 216 chiều
    h_bins = np.clip((h_use / 20.0).astype(int), 0, 17)
    s_bins = np.clip((s_use * 4.0).astype(int), 0, 3)
    v_bins = np.clip((v_use * 3.0).astype(int), 0, 2)
    flat_idx = h_bins * 12 + s_bins * 3 + v_bins
    hist = np.bincount(flat_idx.ravel(), minlength=216).astype(np.float32)
    h_norm = np.linalg.norm(hist)
    if h_norm > 0:
        hist /= h_norm

    # Suy luận tên màu chủ đạo trên phần bánh
    colored_mask = (s > 0.18) & (v > 0.14)
    detected_colors = []
    if int(np.sum(colored_mask)) < 300:
        detected_colors.append("trắng kem")
    else:
        hc = h[colored_mask]
        sc = s[colored_mask]
        vc = v[colored_mask]

        ratios = {
            "đỏ": np.mean(((hc <= 12) | (hc >= 345)) & (sc > 0.45) & (vc < 0.86)),
            "hồng": np.mean((((hc >= 305) & (hc < 345)) | (((hc <= 15) | (hc >= 345)) & (vc >= 0.72) & (sc <= 0.65)))),
            "cam": np.mean((hc > 12) & (hc <= 32) & (sc > 0.45) & (vc > 0.55)),
            "vàng": np.mean((hc > 32) & (hc <= 68) & (vc > 0.52)),
            "nâu": np.mean((hc >= 10) & (hc <= 42) & (vc <= 0.58)),
            "xanh": np.mean((hc >= 70) & (hc <= 250)),
            "tím": np.mean((hc > 250) & (hc < 305)),
        }

        for color_name, ratio in sorted(ratios.items(), key=lambda x: x[1], reverse=True):
            if ratio >= 0.10:
                detected_colors.append(color_name)

        white_ratio = float(np.mean((s <= 0.18) & (v >= 0.78)))
        if white_ratio >= 0.32 and "trắng kem" not in detected_colors:
            detected_colors.append("trắng kem")

    if not detected_colors:
        detected_colors.append("trắng kem")

    return hist.astype(np.float32), ", ".join(detected_colors[:3])


def strip_accents(text: str) -> str:
    s = html.unescape(str(text or "")).lower()
    s = s.replace("đ", "d").replace("Đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def strip_accents_keep_ops(text: str) -> str:
    """Bỏ dấu tiếng Việt nhưng giữ lại các ký tự toán tử tiền tệ/so sánh (<, >, =, -, ., ,)."""
    s = html.unescape(str(text or "")).lower()
    s = s.replace("đ", "d").replace("Đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9\s<>=\-.,]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


SYNONYM_GROUPS = [
    ("socola", "chocolate", "choco", "cacao", "so co la"),
    ("pho mai", "cheese", "cheesecake", "cream cheese"),
    ("tra xanh", "matcha", "green tea"),
    ("dau tay", "dau", "strawberry", "berry"),
    ("bap", "corn"),
    ("ca phe", "coffee", "tiramisu"),
    ("cam", "orange"),
    ("xoai", "mango"),
    ("chanh day", "passion"),
    ("dua", "coconut"),
    ("bo", "avocado"),
    ("bong lan", "sponge", "gateaux", "gato"),
    ("banh cuoi", "wedding", "2 tang", "nhieu tang"),
    ("sinh nhat", "birthday", "sn"),
    ("mini", "nho", "tea break", "cupcake"),
    ("kem tuoi", "vani", "vanilla", "milk", "sua tuoi"),
    ("sua chua", "yogurt"),
    ("do nhung", "red velvet", "velvet"),
]


def expand_text_for_search(raw_text: str) -> str:
    """Chuẩn hóa không dấu + mở rộng từ đồng nghĩa Anh-Việt để tìm kiếm chính xác hơn."""
    norm = strip_accents(raw_text)
    if not norm:
        return ""
    extras = []
    padded = f" {norm} "
    for group in SYNONYM_GROUPS:
        if any(f" {kw} " in padded or (len(kw) >= 4 and kw in norm) for kw in group):
            extras.extend(group)
    if extras:
        return f"{norm} {' '.join(dict.fromkeys(extras))}"
    return norm
