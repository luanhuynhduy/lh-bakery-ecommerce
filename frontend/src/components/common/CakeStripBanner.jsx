import { useEffect, useMemo, useState } from 'react';
import { ArrowRightOutlined } from '@ant-design/icons';
import { productApi } from '../../api/productApi';

const shuffleList = (items) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const hexToRgba = (hex, alpha) => {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(43, 22, 21, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export default function CakeStripBanner({
  variant = 'custom', // 'home' | 'custom'
  promoSlides = [],
  intervalMs = 7000,
  onPromoAction,
  onCakeClick,
  forceSlideIndex = null,
}) {
  const [pool, setPool] = useState([]);
  const [activeSlide, setActiveSlide] = useState(0);

  // Lấy ngẫu nhiên một nhóm lớn ảnh bánh thật từ kho sản phẩm của web
  useEffect(() => {
    let mounted = true;
    productApi
      .getProducts({ category: 'all', page: 1, limit: 48 })
      .then((res) => {
        if (!mounted) return;
        const valid = (res.data?.products || []).filter((p) => p.image && p.name);
        if (valid.length > 0) {
          setPool(shuffleList(valid));
          setActiveSlide(0);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  // Gom thành nhiều dải, mỗi dải 4 ảnh bánh khác nhau
  const stripSlides = useMemo(() => {
    if (pool.length === 0) return [];
    const targetCount = variant === 'home' ? Math.max(promoSlides.length, 3) : 5;
    const perStrip = 4;
    const result = [];

    for (let s = 0; s < targetCount; s += 1) {
      const strip = [];
      for (let i = 0; i < perStrip; i += 1) {
        strip.push(pool[(s * perStrip + i) % pool.length]);
      }
      result.push(strip);
    }
    return result;
  }, [pool, variant, promoSlides.length]);

  const totalSlides =
    variant === 'home'
      ? Math.max(promoSlides.length, 1)
      : Math.max(stripSlides.length, 1);

  const displayIndex =
    typeof forceSlideIndex === 'number' && forceSlideIndex >= 0
      ? forceSlideIndex % Math.max(totalSlides, 1)
      : activeSlide % Math.max(totalSlides, 1);

  // Tự động đổi dải ảnh sau mỗi intervalMs
  useEffect(() => {
    if (totalSlides <= 1 || typeof forceSlideIndex === 'number') return undefined;
    const timer = setTimeout(() => {
      setActiveSlide((prev) => (prev + 1) % totalSlides);
    }, intervalMs);
    return () => clearTimeout(timer);
  }, [displayIndex, totalSlides, intervalMs, forceSlideIndex]);

  const currentStrip = stripSlides[displayIndex % Math.max(stripSlides.length, 1)] || [];
  const currentPromo =
    promoSlides.length > 0 ? promoSlides[displayIndex % promoSlides.length] : null;
  const hasCustomImage = variant === 'home' && Boolean(currentPromo?.imageUrl);
  const showOverlayText = currentPromo ? currentPromo.showTextOverlay !== false : true;
  const accentColor = currentPromo?.accentColor || '#C87D55';
  const overlayColor = currentPromo?.overlayColor || '#2B1615';

  const heightClass =
    variant === 'home' ? 'h-[275px] sm:h-[295px]' : 'h-[190px] sm:h-[210px]';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[26px] border border-[#EAD7C5] bg-[#F3E6D8] shadow-[0_14px_36px_rgba(74,44,42,0.1)] ${heightClass}`}
    >
      {/* ẢNH BANNER LỄ HỘI RIÊNG HOẶC DẢI 4 HÌNH ẢNH BÁNH SẮC NÉT */}
      {hasCustomImage ? (
        <div
          key={`custom-banner-${currentPromo.id || displayIndex}`}
          onClick={() => {
            if (!showOverlayText && currentPromo?.targetTag) {
              onPromoAction?.(currentPromo.targetTag);
            }
          }}
          className={`h-full w-full overflow-hidden bg-[#FFF9F2] ${
            !showOverlayText && onPromoAction ? 'cursor-pointer' : ''
          }`}
        >
          <img
            src={currentPromo.imageUrl}
            alt={currentPromo.title || 'Banner LH Bakery'}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.02]"
          />
        </div>
      ) : currentStrip.length > 0 ? (
        <div
          key={`strip-${displayIndex}`}
          className="grid h-full w-full grid-cols-2 gap-1 bg-[#FCF7F1] sm:grid-cols-4"
        >
          {currentStrip.map((cake, idx) => (
            <div
              key={`${cake.id}-${idx}`}
              onClick={() => onCakeClick?.(cake)}
              className={`group relative h-full w-full overflow-hidden bg-[#FFF9F2] ${
                onCakeClick ? 'cursor-pointer' : ''
              }`}
            >
              <img
                src={cake.image}
                alt={cake.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />

              {/* Ở trang Custom: hiển thị tên trực tiếp trên từng ảnh bánh trong dải */}
              {variant === 'custom' && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#241312]/85 via-[#241312]/40 to-transparent" />
                  <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5">
                    <div className="line-clamp-1 font-serif text-xs font-bold text-white drop-shadow-xs sm:text-sm">
                      {cake.name}
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        /* Khung chờ khi đang tải dải ảnh */
        <div className="grid h-full w-full grid-cols-2 gap-1 bg-[#FCF7F1] sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-full w-full animate-pulse bg-[#EFE1D3]" />
          ))}
        </div>
      )}

      {/* LỚP CHỮ QUẢNG CÁO CHO TRANG CHỦ */}
      {variant === 'home' && currentPromo && showOverlayText && (
        <>
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(to top, ${hexToRgba(overlayColor, 0.9)} 0%, ${hexToRgba(
                overlayColor,
                0.38
              )} 48%, rgba(0, 0, 0, 0) 100%)`,
            }}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end p-5 sm:p-7">
            {currentPromo.badge && (
              <span
                className="inline-flex w-fit items-center rounded-full px-3 py-0.5 text-[11px] font-semibold text-white shadow-xs"
                style={{ backgroundColor: accentColor }}
              >
                {currentPromo.badge}
              </span>
            )}

            {currentPromo.title && (
              <h1 className="mt-2 max-w-2xl font-serif text-xl font-bold leading-snug text-white drop-shadow-xs sm:text-3xl">
                {currentPromo.title}
              </h1>
            )}

            {currentPromo.desc && (
              <p className="mt-1 hidden max-w-xl text-xs leading-relaxed text-[#F9E9DF] sm:block sm:text-sm">
                {currentPromo.desc}
              </p>
            )}

            {currentPromo.ctaLabel && (
              <div className="pointer-events-auto mt-3.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onPromoAction?.(currentPromo.targetTag || 'all')}
                  className="flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#4A2C2A] shadow-md transition hover:opacity-90 sm:text-sm"
                >
                  <span>{currentPromo.ctaLabel}</span>
                  <ArrowRightOutlined style={{ color: accentColor }} />
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Nhãn nhỏ trên cùng bên trái cho trang Custom */}
      {variant === 'custom' && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-[#2B1615]/70 px-3 py-1 text-[11px] font-semibold text-[#FFF7EE]">
          Mẫu bánh gợi ý • Nhấn vào ảnh để dùng làm mẫu
        </div>
      )}

      {/* Chấm chuyển slide góc phải trên */}
      {totalSlides > 1 && (
        <div className="absolute top-3.5 right-4 z-20 flex items-center gap-1.5 rounded-full bg-[#2B1615]/45 px-2.5 py-1">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setActiveSlide(idx)}
              className={`h-1.5 cursor-pointer rounded-full transition-all ${
                idx === displayIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
