const axios = require('axios');

const AI_BASE_URL = (process.env.AI_SERVICE_URL || '').replace(/\/+$/, '');
const AI_FORECAST_URL =
  process.env.AI_FORECAST_URL ||
  (AI_BASE_URL
    ? `${AI_BASE_URL}/api/ai/predict-next-month`
    : process.env.NODE_ENV === 'production'
      ? ''
      : 'http://localhost:8000/api/ai/predict-next-month');
const AI_FORECAST_TIMEOUT_MS = Number(process.env.AI_FORECAST_TIMEOUT_MS || 15000);

const SEASONALITY_BY_MONTH = {
  1: { factor: 1.18, note: 'Cao điểm tất niên và cận Tết Nguyên Đán, nhu cầu bánh tiệc tăng cao.' },
  2: { factor: 1.24, note: 'Mùa Tết và Valentine 14/2 giúp bùng nổ đơn bánh đôi và bánh quà tặng.' },
  3: { factor: 1.12, note: 'Dịp Quốc tế Phụ nữ 8/3 tạo sóng đặt bánh kem hoa và bánh thiết kế.' },
  4: { factor: 1.0, note: 'Nhu cầu ổn định theo các dịp sinh nhật và tụ họp gia đình.' },
  5: { factor: 1.05, note: 'Ngày của Mẹ và lễ tổng kết học kỳ làm tăng nhẹ nhu cầu bánh tiệc.' },
  6: { factor: 1.04, note: 'Dịp Quốc tế Thiếu nhi 1/6 và các tiệc sinh nhật mùa hè.' },
  7: { factor: 0.96, note: 'Mùa thấp điểm nhẹ giữa năm, nên đẩy mạnh combo ưu đãi giữ khách.' },
  8: { factor: 0.98, note: 'Sức mua tăng dần về cuối tháng khi chuẩn bị bước vào năm học mới.' },
  9: { factor: 1.08, note: 'Tựu trường và mùa Trung Thu kéo theo lượng đơn quà tặng và tea break.' },
  10: { factor: 1.15, note: 'Dịp 20/10 Phụ nữ Việt Nam và Halloween thúc đẩy mạnh bánh trang trí chủ đề.' },
  11: { factor: 1.14, note: 'Ngày Nhà giáo Việt Nam 20/11 tạo cao điểm đặt bánh tri ân và hoa kem.' },
  12: { factor: 1.28, note: 'Mùa lễ hội Giáng Sinh & tiệc tất niên cuối năm — tháng cao điểm lớn nhất năm.' },
};

const roundMoney = (val) => Math.max(0, Math.round(Number(val || 0) / 1000) * 1000);

const fallbackEnsemblePredict = (features) => {
  const {
    avg_daily_revenue_k,
    recent_7d_vs_prev_7d,
    weekend_share,
    bank_ratio,
    cancel_rate,
    out_of_stock_ratio,
    avg_rating,
    custom_order_ratio,
    seasonality_factor,
  } = features;

  const multiplier = Math.min(
    1.65,
    Math.max(
      0.65,
      0.92 +
        0.22 * (recent_7d_vs_prev_7d - 1.0) +
        0.14 * (seasonality_factor - 1.0) +
        0.08 * (bank_ratio - 0.5) +
        0.06 * (avg_rating - 4.0) +
        0.09 * custom_order_ratio +
        0.05 * (weekend_share - 0.45) -
        0.38 * cancel_rate -
        0.32 * out_of_stock_ratio
    )
  );
  return roundMoney(avg_daily_revenue_k * 30 * 1000 * multiplier);
};

const generateNextMonthForecast = async ({
  paidOrders = [],
  dailySeries = [],
  areaStats = [],
  topProducts = [],
  totalRevenue = 0,
  bankRevenue = 0,
  codRevenue = 0,
  cancelledOrdersCount = 0,
  totalOrdersCount = 0,
  customOrdersCount = 0,
  outOfStockCount = 0,
  totalCatalogCount = 0,
  avgRating = 4.6,
  approvedReviewsCount = 0,
  pendingReviewsCount = 0,
}) => {
  const now = new Date();
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextMonthNum = nextMonthDate.getMonth() + 1;
  const nextMonthLabel = `Tháng ${String(nextMonthNum).padStart(2, '0')}/${nextMonthDate.getFullYear()}`;
  const seasonalInfo = SEASONALITY_BY_MONTH[nextMonthNum] || SEASONALITY_BY_MONTH[12];

  // Tính doanh thu 7 ngày gần nhất vs 7 ngày liền trước (trong chuỗi 14 ngày)
  const prev7Days = dailySeries.slice(0, 7);
  const recent7Days = dailySeries.slice(7, 14);
  const prev7Rev = prev7Days.reduce((s, d) => s + Number(d.totalRevenue || 0), 0);
  const recent7Rev = recent7Days.reduce((s, d) => s + Number(d.totalRevenue || 0), 0);
  const activeDays14 = dailySeries.filter((d) => Number(d.totalRevenue || 0) > 0).length;

  // Tỷ lệ tăng trưởng 7 ngày gần nhất
  let recent7dGrowthRatio = 1.05;
  if (prev7Rev > 0 && recent7Rev > 0) {
    recent7dGrowthRatio = Math.min(1.65, Math.max(0.65, recent7Rev / prev7Rev));
  } else if (recent7Rev > 0 && prev7Rev === 0) {
    recent7dGrowthRatio = 1.18;
  }

  // Doanh thu trung bình ngày làm nền dự báo (chia đúng cho 14 ngày trong chuỗi 14 ngày gần nhất)
  const sum14Rev = prev7Rev + recent7Rev;
  let fallbackDays = 14;
  if (sum14Rev === 0 && paidOrders.length > 0) {
    const timestamps = paidOrders
      .map((o) => new Date(o.paidAt || o.updatedAt || o.createdAt).getTime())
      .filter((t) => Number.isFinite(t));
    if (timestamps.length > 0) {
      const oldest = Math.min(...timestamps);
      fallbackDays = Math.max(14, Math.ceil((now.getTime() - oldest) / (24 * 60 * 60 * 1000)));
    }
  }
  const avgDailyRevenueVnd =
    sum14Rev > 0
      ? sum14Rev / 14
      : paidOrders.length > 0
        ? totalRevenue / fallbackDays
        : 0;

  const avgOrderValueVnd =
    paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 320000;

  // Tỷ trọng cuối tuần (Thứ 6, Thứ 7, Chủ nhật)
  let weekendRev = 0;
  let voucherOrdersCount = 0;
  for (const o of paidOrders) {
    const dt = new Date(o.paidAt || o.updatedAt || o.createdAt);
    const day = dt.getDay();
    if (day === 0 || day === 5 || day === 6) {
      weekendRev += Number(o.totalPayNow || 0);
    }
    if (o.voucherCode) voucherOrdersCount += 1;
  }
  const weekendShare = totalRevenue > 0 ? weekendRev / totalRevenue : 0.45;
  const bankRatio = totalRevenue > 0 ? bankRevenue / totalRevenue : 0.5;
  const cancelRate = totalOrdersCount > 0 ? cancelledOrdersCount / totalOrdersCount : 0;
  const outOfStockRatio = totalCatalogCount > 0 ? outOfStockCount / totalCatalogCount : 0;
  const customOrderRatio =
    totalOrdersCount > 0 ? Math.min(1, customOrdersCount / totalOrdersCount) : 0;
  const voucherUsageRatio = paidOrders.length > 0 ? voucherOrdersCount / paidOrders.length : 0;

  const modelFeatures = {
    avg_daily_revenue_k: Number((avgDailyRevenueVnd / 1000).toFixed(2)),
    recent_7d_vs_prev_7d: Number(recent7dGrowthRatio.toFixed(3)),
    weekend_share: Number(weekendShare.toFixed(3)),
    avg_order_value_k: Number((avgOrderValueVnd / 1000).toFixed(2)),
    bank_ratio: Number(bankRatio.toFixed(3)),
    cancel_rate: Number(cancelRate.toFixed(3)),
    out_of_stock_ratio: Number(outOfStockRatio.toFixed(3)),
    avg_rating: Number((avgRating || 4.6).toFixed(2)),
    custom_order_ratio: Number(customOrderRatio.toFixed(3)),
    seasonality_factor: seasonalInfo.factor,
  };

  let predictedRevenue = 0;
  let modelSource = 'Heuristic Fallback Baseline (Node)';
  let modelName = 'Heuristic Trend Fallback';
  let modelR2 = null;
  let isFallback = true;

  if (paidOrders.length === 0) {
    predictedRevenue = 0;
  } else {
    if (AI_FORECAST_URL) {
      try {
        const { data } = await axios.post(AI_FORECAST_URL, modelFeatures, {
          timeout: AI_FORECAST_TIMEOUT_MS,
        });
        if (data && typeof data.predictedRevenueVnd === 'number' && data.predictedRevenueVnd > 0) {
          predictedRevenue = roundMoney(data.predictedRevenueVnd);
          modelSource = 'AI Service (Trained Joblib Ensemble)';
          modelName = data.metrics?.modelName || 'GradientBoosting + Ridge Regression';
          modelR2 = data.metrics?.r2 ?? null;
          isFallback = false;
        }
      } catch (err) {
        console.warn('[Forecast] AI service unavailable, using fallback:', err.message);
        predictedRevenue = fallbackEnsemblePredict(modelFeatures);
      }
    }
    if (predictedRevenue <= 0 && avgDailyRevenueVnd > 0) {
      predictedRevenue = fallbackEnsemblePredict(modelFeatures);
      isFallback = true;
    }
  }

  const currentBaselineMonthly = roundMoney(avgDailyRevenueVnd * 30);
  const growthPercent =
    currentBaselineMonthly > 0
      ? Number(
          (((predictedRevenue - currentBaselineMonthly) / currentBaselineMonthly) * 100).toFixed(1)
        )
      : 0;
  const predictedOrders =
    predictedRevenue > 0 ? Math.max(1, Math.round(predictedRevenue / Math.max(150000, avgOrderValueVnd))) : 0;
  const recommendedTargetRevenue =
    predictedRevenue > 0 ? roundMoney(predictedRevenue * 1.1) : 0;
  const confidenceLow = roundMoney(predictedRevenue * 0.92);
  const confidenceHigh = roundMoney(predictedRevenue * 1.09);

  // Phân bổ dự báo 4 tuần tháng tới (cuối tháng thường cao điểm hơn đầu tháng)
  const weekWeights = [0.22, 0.24, 0.25, 0.29];
  const weeklyForecast = weekWeights.map((w, idx) => ({
    week: `Tuần ${idx + 1}`,
    revenue: roundMoney(predictedRevenue * w),
    orders: Math.max(0, Math.round(predictedOrders * w)),
  }));

  // 1) Lý do dự đoán xu hướng tháng tiếp theo (bám sát dữ liệu thật)
  const reasons = [];
  if (paidOrders.length === 0) {
    reasons.push('Chưa có đơn hàng hoàn tất để tính đà tăng trưởng, mô hình đang chờ dữ liệu doanh thu đầu tiên.');
  } else {
    const momentumPct = Math.round((recent7dGrowthRatio - 1) * 100);
    reasons.push(
      momentumPct >= 0
        ? `Đà doanh thu 7 ngày gần nhất (${recent7Rev.toLocaleString('vi-VN')} ₫) đang tăng ${momentumPct}% so với 7 ngày trước đó (${prev7Rev.toLocaleString('vi-VN')} ₫).`
        : `Doanh thu 7 ngày gần nhất (${recent7Rev.toLocaleString('vi-VN')} ₫) giảm ${Math.abs(momentumPct)}% so với 7 ngày trước (${prev7Rev.toLocaleString('vi-VN')} ₫), cần kích cầu đầu tháng tới.`
    );
    reasons.push(
      `Mùa vụ ${nextMonthLabel} có hệ số nhu cầu x${seasonalInfo.factor.toFixed(2)}: ${seasonalInfo.note}`
    );
    reasons.push(
      `Sức mua tập trung vào cuối tuần (Thứ 6 – Chủ Nhật chiếm ${Math.round(weekendShare * 100)}% doanh thu) với giá trị trung bình ${avgOrderValueVnd.toLocaleString('vi-VN')} ₫/đơn.`
    );
    if (topProducts.length > 0) {
      const topShare = totalRevenue > 0 ? Math.round((topProducts[0].revenue / totalRevenue) * 100) : 0;
      reasons.push(
        `Mẫu bánh chủ lực "${topProducts[0].name}" dẫn đầu (${topProducts[0].quantity} bánh, chiếm ~${topShare}% doanh thu sản phẩm) tiếp tục là động lực mua sắm tháng tới.`
      );
    }
    if (areaStats.length > 0) {
      reasons.push(
        `Khu vực ${areaStats[0].label} đóng góp nhiều đơn nhất (${areaStats[0].orderCount} đơn — ${Number(areaStats[0].revenue).toLocaleString('vi-VN')} ₫), tạo nền khách quen quay lại.`
      );
    }
  }

  // 2) Thế mạnh hiện tại giúp hoàn thành mục tiêu
  const strengths = [];
  if (bankRatio >= 0.45) {
    strengths.push(
      `Tỷ lệ thanh toán chuyển khoản đạt ${Math.round(bankRatio * 100)}% (${bankRevenue.toLocaleString('vi-VN')} ₫), giúp xoay vòng vốn nhanh và giảm rủi ro hoàn đơn COD.`
    );
  }
  if (avgRating >= 4.2 && approvedReviewsCount > 0) {
    strengths.push(
      `Điểm đánh giá trung bình đạt ${avgRating.toFixed(1)}/5.0 sao trên ${approvedReviewsCount} bình luận công khai, tăng tỷ lệ chuyển đổi khách mới.`
    );
  }
  if (topProducts.length >= 2) {
    strengths.push(
      `Nhóm bánh bán chạy rõ rệt (${topProducts[0].name}, ${topProducts[1].name}), dễ đóng gói thành combo sinh nhật/quà tặng nâng AOV.`
    );
  }
  if (customOrdersCount > 0) {
    strengths.push(
      `Đã ghi nhận ${customOrdersCount} yêu cầu thiết kế bánh theo yêu cầu — phân khúc biên lợi nhuận cao giúp bứt phá doanh thu.`
    );
  }
  if (voucherUsageRatio > 0 || paidOrders.length > 0) {
    strengths.push(
      `Hệ sinh thái Minigame săn Voucher & Tìm bánh theo hình ảnh đang hỗ trợ giữ chân khách quay lại mua sắm.`
    );
  }

  // 3) Thách thức để hoàn thành mục tiêu tháng tới
  const challenges = [];
  if (outOfStockRatio >= 0.15) {
    challenges.push(
      `Tỷ lệ mẫu bánh hết hàng đang ở mức ${Math.round(outOfStockRatio * 100)}% (${outOfStockCount}/${totalCatalogCount} mẫu) — dễ thất thoát đơn vào giờ cao điểm cuối tuần.`
    );
  } else {
    challenges.push(
      `Hiện có ${outOfStockCount}/${totalCatalogCount} mẫu đang hết hàng; cần duy trì tồn kho ổn định cho nhóm bánh hot khi bước vào ${nextMonthLabel}.`
    );
  }
  if (cancelRate >= 0.08) {
    challenges.push(
      `Tỷ lệ hủy đơn đang ở mức ${Math.round(cancelRate * 100)}% (${cancelledOrdersCount}/${totalOrdersCount} đơn), kéo giảm doanh thu thực nhận so với mục tiêu.`
    );
  }
  if (pendingReviewsCount > 0) {
    challenges.push(
      `Có ${pendingReviewsCount} bình luận vi phạm/spam đang chờ duyệt — cần xử lý thường xuyên để giữ uy tín hình ảnh tiệm trên trang chi tiết bánh.`
    );
  }
  if (codRevenue > bankRevenue) {
    challenges.push(
      `Tỷ trọng tiền mặt COD còn cao (${Math.round((1 - bankRatio) * 100)}%), cần theo sát đối soát giao vận và xác nhận đơn kỹ để tránh bom hàng.`
    );
  }
  if (areaStats.some((a) => a.area === 'TPHCM' || a.area === 'CU_CHI')) {
    challenges.push(
      `Đơn hàng giao tuyến xa (TP.HCM / Củ Chi) đòi hỏi bảo quản lạnh nghiêm ngặt khi sản lượng tăng mạnh trong ${nextMonthLabel}.`
    );
  }

  // 4) Đề xuất hành động đạt mục tiêu
  const actionPlan = [
    outOfStockCount > 0
      ? `Mở lại tồn kho ưu tiên cho nhóm bánh bán chạy và giảm số mẫu hết hàng (${outOfStockCount} mẫu) xuống dưới 10% trước tuần đầu ${nextMonthLabel}.`
      : `Chuẩn bị trước nguyên liệu cho top 3 bánh bán chạy nhất để đáp ứng nhu cầu cuối tuần tăng cao.`,
    `Đẩy mạnh ưu đãi freeship / voucher nhẹ cho đơn chuyển khoản trước để nâng tỷ lệ thanh toán online trên ${Math.max(60, Math.round(bankRatio * 100) + 10)}%.`,
    `Tập trung truyền thông bánh tiệc & bánh thiết kế riêng vào 2 tuần cuối tháng — giai đoạn chiếm ~54% tổng sản lượng tháng tới.`,
  ];

  return {
    nextMonthLabel,
    predictedRevenue,
    currentBaselineMonthly,
    recommendedTargetRevenue,
    confidenceLow,
    confidenceHigh,
    predictedOrders,
    predictedAvgOrderValue: avgOrderValueVnd,
    growthPercent,
    trendDirection: growthPercent > 3 ? 'UP' : growthPercent < -3 ? 'DOWN' : 'STABLE',
    seasonalityFactor: seasonalInfo.factor,
    seasonalityNote: seasonalInfo.note,
    weeklyForecast,
    reasons,
    strengths,
    challenges,
    actionPlan,
    modelMeta: {
      modelName,
      modelSource,
      r2Score: modelR2,
      isFallback,
      analyzedOrders: paidOrders.length,
      analyzedReviews: approvedReviewsCount + pendingReviewsCount,
    },
  };
};

module.exports = {
  generateNextMonthForecast,
};
