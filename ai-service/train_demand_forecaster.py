import os
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
os.makedirs(DATA_DIR, exist_ok=True)
MODEL_PATH = os.path.join(DATA_DIR, "demand_forecaster.joblib")

FEATURE_COLUMNS = [
    "avg_daily_revenue_k",      # Doanh thu TB/ngày gần đây (nghìn đồng)
    "recent_7d_vs_prev_7d",     # Tỷ lệ tăng trưởng 7 ngày gần nhất / 7 ngày trước
    "weekend_share",            # Tỷ trọng doanh thu cuối tuần (T6-CN)
    "avg_order_value_k",        # Giá trị đơn TB (nghìn đồng)
    "bank_ratio",               # Tỷ lệ thanh toán chuyển khoản (0-1)
    "cancel_rate",              # Tỷ lệ hủy đơn (0-1)
    "out_of_stock_ratio",       # Tỷ lệ mẫu bánh hết hàng (0-1)
    "avg_rating",               # Điểm đánh giá TB (1-5)
    "custom_order_ratio",       # Tỷ lệ đơn thiết kế bánh (0-1)
    "seasonality_factor",       # Hệ số mùa vụ tháng kế tiếp (0.9 - 1.35)
]

SEASONALITY_BY_MONTH = {
    1: 1.18,   # Cận Tết / Tất niên
    2: 1.24,   # Tết + Valentine 14/2
    3: 1.12,   # 8/3 Quốc tế Phụ nữ
    4: 1.00,
    5: 1.05,   # Ngày của Mẹ / Tổng kết
    6: 1.04,   # 1/6 Thiếu nhi
    7: 0.96,
    8: 0.98,
    9: 1.08,   # Trung Thu / Tựu trường
    10: 1.15,  # 20/10 Phụ nữ Việt Nam + Halloween
    11: 1.14,  # 20/11 Nhà giáo Việt Nam
    12: 1.28,  # Giáng Sinh + Tiệc cuối năm
}


def build_synthetic_bakery_history(n_samples: int = 1800, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    avg_daily_rev_k = rng.uniform(350.0, 4800.0, n_samples)
    recent_growth = rng.normal(1.04, 0.18, n_samples).clip(0.55, 1.75)
    weekend_share = rng.uniform(0.32, 0.68, n_samples)
    aov_k = rng.uniform(210.0, 620.0, n_samples)
    bank_ratio = rng.uniform(0.25, 0.85, n_samples)
    cancel_rate = rng.uniform(0.0, 0.25, n_samples)
    oos_ratio = rng.uniform(0.0, 0.45, n_samples)
    avg_rating = rng.uniform(3.4, 5.0, n_samples)
    custom_ratio = rng.uniform(0.02, 0.35, n_samples)
    months = rng.integers(1, 13, n_samples)
    seasonality = np.array([SEASONALITY_BY_MONTH[int(m)] for m in months], dtype=float)

    # Quan hệ phi tuyến giữa vận hành tiệm bánh và hệ số tăng trưởng tháng tới
    trend_multiplier = (
        0.92
        + 0.22 * (recent_growth - 1.0)
        + 0.14 * (seasonality - 1.0)
        + 0.08 * (bank_ratio - 0.5)
        + 0.06 * (avg_rating - 4.0)
        + 0.09 * custom_ratio
        + 0.05 * (weekend_share - 0.45)
        - 0.38 * cancel_rate
        - 0.32 * oos_ratio
    )
    noise = rng.normal(0.0, 0.035, n_samples)
    effective_multiplier = np.clip(trend_multiplier + noise, 0.62, 1.65)

    next_month_revenue_k = avg_daily_rev_k * 30.0 * effective_multiplier

    return pd.DataFrame({
        "avg_daily_revenue_k": avg_daily_rev_k,
        "recent_7d_vs_prev_7d": recent_growth,
        "weekend_share": weekend_share,
        "avg_order_value_k": aov_k,
        "bank_ratio": bank_ratio,
        "cancel_rate": cancel_rate,
        "out_of_stock_ratio": oos_ratio,
        "avg_rating": avg_rating,
        "custom_order_ratio": custom_ratio,
        "seasonality_factor": seasonality,
        "target_next_month_k": next_month_revenue_k,
    })


def train_and_save():
    df = build_synthetic_bakery_history(n_samples=1800, seed=42)
    X = df[FEATURE_COLUMNS]
    y = df["target_next_month_k"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    gbr_model = GradientBoostingRegressor(
        n_estimators=220,
        learning_rate=0.06,
        max_depth=4,
        subsample=0.9,
        random_state=42,
    )
    ridge_model = Pipeline([
        ("scaler", StandardScaler()),
        ("ridge", Ridge(alpha=1.5)),
    ])

    gbr_model.fit(X_train, y_train)
    ridge_model.fit(X_train, y_train)

    pred_gbr = gbr_model.predict(X_test)
    pred_ridge = ridge_model.predict(X_test)
    pred_ens = 0.7 * pred_gbr + 0.3 * pred_ridge

    r2 = float(r2_score(y_test, pred_ens))
    mae_k = float(mean_absolute_error(y_test, pred_ens))

    print(f"Ensemble Demand Forecaster -> Test R2: {r2:.4f}, MAE: {mae_k:,.1f}k VND")

    # Huấn luyện lại trên toàn bộ tập dữ liệu trước khi lưu
    gbr_model.fit(X, y)
    ridge_model.fit(X, y)

    artifact = {
        "gbr": gbr_model,
        "ridge": ridge_model,
        "feature_columns": FEATURE_COLUMNS,
        "seasonality_by_month": SEASONALITY_BY_MONTH,
        "metrics": {
            "r2": round(r2, 4),
            "maeVnd": int(round(mae_k * 1000)),
            "trainSamples": len(df),
            "modelName": "GradientBoosting + Ridge Regression Ensemble",
        },
    }
    joblib.dump(artifact, MODEL_PATH)
    print(f"-> Da luu mo hinh du bao xu huong: {MODEL_PATH}")


if __name__ == "__main__":
    train_and_save()
