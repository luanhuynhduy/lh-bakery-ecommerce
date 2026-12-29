import { useState } from 'react';
import { Button, Spin } from 'antd';

const formatShortVnd = (val) => {
  const n = Number(val || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return `${n}`;
};

export default function RevenueCharts({
  revenueStats,
  forecast,
  loadingForecast = false,
  onCalculateForecast,
}) {
  const [hoveredDay, setHoveredDay] = useState(null);

  const dailySeries = revenueStats?.dailySeries || [];
  const areaStats = revenueStats?.areaStats || [];
  const topProducts = revenueStats?.topProducts || [];

  const bankRev = Number(revenueStats?.bankRevenue || 0);
  const codRev = Number(revenueStats?.codRevenue || 0);
  const totalMethod = bankRev + codRev;
  const bankPct = totalMethod > 0 ? Math.round((bankRev / totalMethod) * 100) : 0;
  const codPct = totalMethod > 0 ? 100 - bankPct : 0;

  const maxDailyRev = Math.max(
    100000,
    ...dailySeries.map((d) => Number(d.totalRevenue || 0))
  );
  const maxProductRev = Math.max(
    100000,
    ...topProducts.map((p) => Number(p.revenue || 0))
  );
  const maxAreaRev = Math.max(
    100000,
    ...areaStats.map((a) => Number(a.revenue || 0))
  );

  // Donut chart geometry (r = 54, circumference = 2 * pi * 54 ≈ 339.29)
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const bankDash = totalMethod > 0 ? (bankRev / totalMethod) * circumference : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 1. BIỂU ĐỒ CỘT DOANH THU 14 NGÀY GẦN NHẤT */}
        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-base font-bold text-[#3F2722]">
                Biểu Đồ Doanh Thu 14 Ngày Gần Nhất
              </h3>
              <p className="text-xs text-[#8C6B5E]">
                So sánh doanh thu Chuyển khoản và Tiền mặt COD theo từng ngày
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-[#2E86C1]">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#2E86C1]" />
                Chuyển khoản
              </span>
              <span className="flex items-center gap-1.5 text-[#E67E22]">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#E67E22]" />
                COD
              </span>
            </div>
          </div>

          <div className="relative mt-4">
            {/* Thanh chi tiết cố định chiều cao để không gây giật layout khi rê chuột */}
            <div className="mb-2 flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE1D3] bg-[#FCF7F1] px-3 py-1.5 text-xs">
              {hoveredDay ? (
                <>
                  <strong className="text-[#3F2722]">
                    Ngày {hoveredDay.label} ({hoveredDay.orderCount} đơn)
                  </strong>
                  <div className="flex flex-wrap gap-3 tabular-nums">
                    <span className="text-[#2E86C1]">
                      CK: {Number(hoveredDay.bankRevenue).toLocaleString('vi-VN')} ₫
                    </span>
                    <span className="text-[#D97706]">
                      COD: {Number(hoveredDay.codRevenue).toLocaleString('vi-VN')} ₫
                    </span>
                    <strong className="text-[#C53048]">
                      Tổng: {Number(hoveredDay.totalRevenue).toLocaleString('vi-VN')} ₫
                    </strong>
                  </div>
                </>
              ) : (
                <span className="text-[#8C6B5E]">
                  Di chuột vào từng cột bên dưới để xem chi tiết doanh thu theo ngày.
                </span>
              )}
            </div>

            <div
              onMouseLeave={() => setHoveredDay(null)}
              className="flex h-56 items-end gap-1.5 border-b border-l border-[#E8D9CA] px-2 pt-6 pb-1"
            >
              {dailySeries.length === 0 ? (
                <div className="m-auto text-xs text-[#9A7A6D]">Chưa có dữ liệu biểu đồ.</div>
              ) : (
                dailySeries.map((d) => {
                  const totalH = Math.round((Number(d.totalRevenue || 0) / maxDailyRev) * 100);
                  const bankRatio =
                    d.totalRevenue > 0 ? (d.bankRevenue / d.totalRevenue) * 100 : 0;
                  const codRatio = d.totalRevenue > 0 ? 100 - bankRatio : 0;

                  return (
                    <div
                      key={d.date}
                      onMouseEnter={() => setHoveredDay(d)}
                      className="group flex h-full flex-1 flex-col items-center justify-end"
                    >
                      <div className="mb-1 h-4 text-[10px] font-semibold text-[#7A5B50] opacity-0 transition-opacity group-hover:opacity-100">
                        {d.totalRevenue > 0 ? formatShortVnd(d.totalRevenue) : ''}
                      </div>

                      <div
                        className="flex w-full max-w-[26px] flex-col justify-end overflow-hidden rounded-t-md bg-[#F7EFE6] transition-all group-hover:brightness-95"
                        style={{ height: `${Math.max(d.totalRevenue > 0 ? 6 : 2, totalH)}%` }}
                      >
                        {d.totalRevenue > 0 ? (
                          <>
                            <div
                              style={{ height: `${codRatio}%` }}
                              className="w-full bg-[#E67E22]"
                            />
                            <div
                              style={{ height: `${bankRatio}%` }}
                              className="w-full bg-[#2E86C1]"
                            />
                          </>
                        ) : (
                          <div className="h-full w-full bg-[#EFE5DA]" />
                        )}
                      </div>

                      <span className="mt-1.5 text-[10px] font-medium text-[#8C6B5E]">
                        {d.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* 2. BIỂU ĐỒ TRÒN TỶ TRỌNG PHƯƠNG THỨC THANH TOÁN */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#EFE1D3] bg-white p-5 lg:col-span-4">
          <div>
            <h3 className="font-serif text-base font-bold text-[#3F2722]">
              Tỷ Trọng Thanh Toán
            </h3>
            <p className="text-xs text-[#8C6B5E]">
              Phân bổ nguồn thu từ Chuyển khoản vs COD
            </p>
          </div>

          <div className="my-4 flex items-center justify-center">
            <div className="relative flex h-40 w-40 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={totalMethod > 0 ? '#E67E22' : '#EFE5DA'}
                  strokeWidth="18"
                />
                {totalMethod > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#2E86C1"
                    strokeWidth="18"
                    strokeDasharray={`${bankDash} ${circumference}`}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-medium text-[#8C6B5E]">Tổng đơn</span>
                <strong className="font-serif text-xl font-bold text-[#3F2722]">
                  {revenueStats?.totalPaidOrders || 0}
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#F4ECE3] pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-[#3F2722]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2E86C1]" />
                Chuyển khoản ({bankPct}%)
              </span>
              <strong className="tabular-nums text-[#2E86C1]">
                {bankRev.toLocaleString('vi-VN')} ₫
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-[#3F2722]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E67E22]" />
                Tiền mặt COD ({codPct}%)
              </span>
              <strong className="tabular-nums text-[#D97706]">
                {codRev.toLocaleString('vi-VN')} ₫
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* 3. TOP MẪU BÁNH DOANH THU CAO & DOANH THU THEO KHU VỰC */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5">
          <h3 className="font-serif text-base font-bold text-[#3F2722]">
            Top Mẫu Bánh Doanh Thu Cao Nhất
          </h3>
          <div className="mt-4 space-y-3">
            {topProducts.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#9A7A6D]">
                Chưa có dữ liệu đơn hoàn tất.
              </div>
            ) : (
              topProducts.map((p) => {
                const widthPct = Math.max(8, Math.round((p.revenue / maxProductRev) * 100));
                return (
                  <div key={p.name}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[#3F2722]" title={p.name}>
                        {p.name} <span className="text-[#8C6B5E]">(SL: {p.quantity})</span>
                      </span>
                      <strong className="shrink-0 tabular-nums text-[#C53048]">
                        {Number(p.revenue).toLocaleString('vi-VN')} ₫
                      </strong>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F5ECE3]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#C87D55] to-[#C84357]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5">
          <h3 className="font-serif text-base font-bold text-[#3F2722]">
            Doanh Thu Theo Khu Vực Giao Hàng
          </h3>
          <div className="mt-4 space-y-3">
            {areaStats.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#9A7A6D]">
                Chưa có dữ liệu khu vực giao hàng.
              </div>
            ) : (
              areaStats.map((a) => {
                const widthPct = Math.max(8, Math.round((a.revenue / maxAreaRev) * 100));
                return (
                  <div key={a.area}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#3F2722]">
                        {a.label} <span className="text-[#8C6B5E]">({a.orderCount} đơn)</span>
                      </span>
                      <strong className="shrink-0 tabular-nums text-[#2F7A4D]">
                        {Number(a.revenue).toLocaleString('vi-VN')} ₫
                      </strong>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EDF7EF]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#4B9B6E] to-[#2F7A4D]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 4. DỰ ĐOÁN XU HƯỚNG MUA HÀNG THÁNG TIẾP THEO (CHỈ TÍNH KHI BẤM NÚT) */}
      <div className="rounded-2xl border border-[#E4D1BF] bg-gradient-to-br from-[#FFFDF9] via-[#FCF6EF] to-[#F9EFE5] p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#3F2722]">
              Dự Đoán Xu Hướng Mua Hàng{forecast?.nextMonthLabel ? ` ${forecast.nextMonthLabel}` : ' Tháng Tiếp Theo'}
            </h3>
            <p className="mt-0.5 text-xs text-[#7A5B50]">
              {forecast
                ? `Tổng hợp từ ${forecast.modelMeta?.analyzedOrders || 0} đơn hoàn tất, ${forecast.modelMeta?.analyzedReviews || 0} bình luận đánh giá, tỷ lệ tồn kho & hệ số mùa vụ (x${forecast.seasonalityFactor})`
                : 'Nhấn nút bên phải để phân tích toàn bộ dữ liệu đơn hàng, tồn kho, đánh giá và lập kế hoạch mục tiêu tháng tới.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {forecast && !loadingForecast && (
              <div
                className={`rounded-xl border px-3.5 py-1.5 text-right ${
                  forecast.growthPercent >= 0
                    ? 'border-[#BFE3CC] bg-[#F2FBF5] text-[#1E6B3E]'
                    : 'border-[#F5C6CB] bg-[#FFF5F5] text-[#C53048]'
                }`}
              >
                <div className="text-[10px] font-bold uppercase">Xu hướng so với hiện tại</div>
                <div className="font-sans text-base font-extrabold tabular-nums">
                  {forecast.growthPercent >= 0
                    ? `+${forecast.growthPercent}%`
                    : `${forecast.growthPercent}%`}
                </div>
              </div>
            )}

            <Button
              type="primary"
              loading={loadingForecast}
              onClick={onCalculateForecast}
              className="!h-10 !rounded-full !px-5 !font-semibold"
            >
              {forecast ? 'Tính toán lại dự đoán' : 'Dự đoán xu hướng tháng tới'}
            </Button>
          </div>
        </div>

        {loadingForecast && (
          <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-[#EAD9C8] bg-white py-10">
            <Spin size="large" />
            <p className="mt-3 text-xs text-[#7A5B50]">
              Đang tổng hợp dữ liệu doanh thu, sản phẩm và tính toán xu hướng tháng tiếp theo...
            </p>
          </div>
        )}

        {!loadingForecast && forecast && (() => {
          const fc = forecast;
          const weekly = fc.weeklyForecast || [];
          const maxWeekRev = Math.max(100000, ...weekly.map((w) => Number(w.revenue || 0)));

          return (
            <div className="mt-4 border-t border-[#EAD9C8] pt-4">
              {/* 4 KPI dự báo */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#EAD9C8] bg-white p-3.5">
                  <div className="text-[11px] font-semibold text-[#8C6B5E] uppercase">
                    Doanh thu dự báo {fc.nextMonthLabel}
                  </div>
                  <div className="mt-1 font-sans text-xl font-extrabold tabular-nums text-[#C87D55]">
                    {Number(fc.predictedRevenue || 0).toLocaleString('vi-VN')} ₫
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8C6B5E]">
                    Biên dao động: {formatShortVnd(fc.confidenceLow)} – {formatShortVnd(fc.confidenceHigh)} ₫
                  </div>
                </div>

                <div className="rounded-xl border border-[#D4EFDF] bg-[#F4FBF7] p-3.5">
                  <div className="text-[11px] font-semibold text-[#2F7A4D] uppercase">
                    Mục tiêu đề xuất (+10%)
                  </div>
                  <div className="mt-1 font-sans text-xl font-extrabold tabular-nums text-[#1E6B3E]">
                    {Number(fc.recommendedTargetRevenue || 0).toLocaleString('vi-VN')} ₫
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#2F7A4D]">
                    Kỳ vọng bứt phá nếu xử lý tốt thách thức
                  </div>
                </div>

                <div className="rounded-xl border border-[#EAD9C8] bg-white p-3.5">
                  <div className="text-[11px] font-semibold text-[#8C6B5E] uppercase">
                    Sản lượng đơn dự kiến
                  </div>
                  <div className="mt-1 font-sans text-xl font-extrabold tabular-nums text-[#3F2722]">
                    ~{fc.predictedOrders || 0} đơn
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8C6B5E]">
                    Nền hiện tại: {Number(fc.currentBaselineMonthly || 0).toLocaleString('vi-VN')} ₫/30 ngày
                  </div>
                </div>

                <div className="rounded-xl border border-[#EAD9C8] bg-white p-3.5">
                  <div className="text-[11px] font-semibold text-[#8C6B5E] uppercase">
                    Giá trị đơn TB (AOV)
                  </div>
                  <div className="mt-1 font-sans text-xl font-extrabold tabular-nums text-[#4A2C2A]">
                    {Number(fc.predictedAvgOrderValue || 0).toLocaleString('vi-VN')} ₫
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8C6B5E]">
                    Ước tính từ các đơn hoàn tất gần đây
                  </div>
                </div>
              </div>

              {/* Biểu đồ phân bổ 4 tuần tháng tới */}
              {weekly.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#EAD9C8] bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-xs text-[#3F2722]">
                      Nhịp tăng trưởng dự kiến theo 4 tuần trong {fc.nextMonthLabel}
                    </strong>
                    <span className="text-[11px] text-[#8C6B5E]">{fc.seasonalityNote}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {weekly.map((w) => {
                      const pct = Math.max(12, Math.round((Number(w.revenue || 0) / maxWeekRev) * 100));
                      return (
                        <div key={w.week} className="rounded-xl border border-[#F3E7DA] bg-[#FCF7F1]/70 p-3">
                          <div className="flex items-center justify-between text-xs font-semibold text-[#5C3D35]">
                            <span>{w.week}</span>
                            <span className="text-[11px] text-[#8C6B5E]">~{w.orders} đơn</span>
                          </div>
                          <div className="mt-1.5 font-sans text-sm font-bold tabular-nums text-[#C87D55]">
                            {Number(w.revenue || 0).toLocaleString('vi-VN')} ₫
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFE2D4]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#C87D55] to-[#D97706]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Lý do - Thế mạnh - Thách thức */}
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-xl border border-[#D6E4F0] bg-[#F7FAFD] p-4">
                  <h4 className="font-serif text-sm font-bold text-[#1F4E78]">
                    Lý Do Dự Đoán Xu Hướng
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#355674]">
                    {(fc.reasons || []).map((item, idx) => (
                      <li key={idx}>- {item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#C9E7D4] bg-[#F4FBF6] p-4">
                  <h4 className="font-serif text-sm font-bold text-[#1E6B3E]">
                    Thế Mạnh Đạt Mục Tiêu
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#25593B]">
                    {(fc.strengths || []).map((item, idx) => (
                      <li key={idx}>- {item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#F5D0CE] bg-[#FFF7F7] p-4">
                  <h4 className="font-serif text-sm font-bold text-[#9C2B3A]">
                    Thách Thức Tháng Tới
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#7A2D37]">
                    {(fc.challenges || []).map((item, idx) => (
                      <li key={idx}>- {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Đề xuất hành động */}
              {fc.actionPlan?.length > 0 && (
                <div className="mt-4 rounded-xl border border-[#EAD9C8] bg-white px-4 py-3 text-xs">
                  <strong className="text-[#4A2C2A]">
                    Kế hoạch hành động đề xuất cho {fc.nextMonthLabel}:
                  </strong>
                  <div className="mt-1.5 flex flex-col gap-1 text-[#5C3D35]">
                    {fc.actionPlan.map((act, idx) => (
                      <div key={idx}>
                        {idx + 1}. {act}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
