import { useEffect, useState, useCallback, useMemo } from 'react';
import { Spin, message } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { productApi } from '../api/productApi';
import { siteApi } from '../api/siteApi';
import CakeShapedCard from '../components/product/CakeShapedCard';
import CakeStripBanner from '../components/common/CakeStripBanner';

const DEFAULT_BANNER_CONFIG = {
  themeKey: 'DEFAULT',
  themeName: 'Thường ngày • LH Bakery',
  festivalIcon: '🎂',
  showAnnouncement: false,
  festivalAnnouncement: '',
  announcementBg: '#4A2C2A',
  announcementTextColor: '#FFF7EE',
  sideCard: {
    badge: 'LH Bakery • Tươi mỗi ngày',
    title: 'Chọn Chiếc Bánh Cho Dịp Đặc Biệt Hôm Nay',
    desc: 'Bánh được làm mới trong ngày, ít ngọt vừa miệng và giao lạnh cẩn thận tại Bình Dương & TP.HCM.',
    accentColor: '#C87D55',
    primaryCtaLabel: 'Xem thực đơn',
    primaryTargetTag: 'all',
    secondaryCtaLabel: 'Săn bánh đang giảm giá',
    secondaryTargetTag: 'sale',
  },
  slides: [
    {
      id: 'b1',
      enabled: true,
      badge: 'Ưu đãi trong ngày',
      title: 'Giảm đến 25% bộ sưu tập bánh kem tươi mỗi ngày',
      desc: 'Cốt bánh bông lan mềm ẩm kết hợp kem tươi ít ngọt, tặng kèm nến & thiệp chúc mừng theo yêu cầu.',
      ctaLabel: 'Xem bánh khuyến mãi',
      targetTag: 'sale',
      imageUrl: '',
      showTextOverlay: true,
      accentColor: '#C87D55',
      overlayColor: '#2B1615',
    },
    {
      id: 'b2',
      enabled: true,
      badge: 'Bánh mới ra lò',
      title: 'Hương vị bánh bắp & Cheese Cake thanh nhẹ chuẩn gu',
      desc: 'Mỗi chiếc bánh được hoàn thiện tỉ mỉ trước khi giao để giữ trọn độ xốp mềm và hương thơm tự nhiên.',
      ctaLabel: 'Xem bánh mới',
      targetTag: 'new',
      imageUrl: '',
      showTextOverlay: true,
      accentColor: '#C87D55',
      overlayColor: '#2B1615',
    },
    {
      id: 'b3',
      enabled: true,
      badge: 'Giao lạnh trong 2 giờ',
      title: 'Hơn 100 mẫu bánh sinh nhật & tiệc trà sẵn sàng phục vụ',
      desc: 'Hỗ trợ viết chữ miễn phí lên mặt bánh và đóng hộp cẩn thận trước khi giao tận tay.',
      ctaLabel: 'Xem mẫu bán chạy',
      targetTag: 'hot',
      imageUrl: '',
      showTextOverlay: true,
      accentColor: '#C87D55',
      overlayColor: '#2B1615',
    },
  ],
};

const QUICK_CATEGORIES = [
  { label: 'Bánh Kem Sinh Nhật', tag: 'all', desc: 'Kem tươi ít ngọt' },
  { label: 'Mẫu Bán Chạy', tag: 'hot', desc: 'Đặt nhiều nhất tuần' },
  { label: 'Đang Giảm Giá', tag: 'sale', desc: 'Ưu đãi lên đến 25%' },
  { label: 'Bộ Sưu Tập Mới', tag: 'new', desc: 'Vừa ra lò hôm nay' },
];

export default function HomePage({
  onSelectProduct,
  onAddToCart,
  onGoToProducts,
  onGoToMinigame,
  onGoToCustomCake,
}) {
  const [loading, setLoading] = useState(true);
  const [bannerConfig, setBannerConfig] = useState(DEFAULT_BANNER_CONFIG);
  const [highlights, setHighlights] = useState({
    totalCatalogCount: 0,
    hotProducts: [],
    saleProducts: [],
    newProducts: [],
  });

  const fetchHighlights = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      const [hlRes, bannerRes] = await Promise.all([
        productApi.getHighlights(refresh),
        siteApi.getBanners().catch(() => null),
      ]);
      const data = hlRes.data;
      setHighlights({
        totalCatalogCount: data.totalCatalogCount || 0,
        hotProducts: data.hotProducts || [],
        saleProducts: data.saleProducts || [],
        newProducts: data.newProducts || [],
      });
      if (bannerRes?.data?.config) {
        setBannerConfig(bannerRes.data.config);
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Không tải được dữ liệu bánh nổi bật.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHighlights(false);
  }, [fetchHighlights]);

  const handleBannerTarget = (targetTag) => {
    if (targetTag === 'minigame') {
      onGoToMinigame?.();
      return;
    }
    if (targetTag === 'custom-cake') {
      onGoToCustomCake?.();
      return;
    }
    onGoToProducts?.({ tag: targetTag || 'all' });
  };

  const activeSlides = useMemo(() => {
    const slides = bannerConfig?.slides || DEFAULT_BANNER_CONFIG.slides;
    const enabled = slides.filter((s) => s.enabled !== false);
    return enabled.length > 0 ? enabled : slides;
  }, [bannerConfig]);

  const sideCard = bannerConfig?.sideCard || DEFAULT_BANNER_CONFIG.sideCard;
  const sideAccent = sideCard.accentColor || '#C87D55';

  const renderSection = ({
    eyebrow,
    title,
    subtitle,
    accentColor,
    products,
    filterTag,
    tintedBg = false,
  }) => {
    if (!products.length) return null;
    return (
      <section className={tintedBg ? 'bg-[#F5ECE3]/60 py-11' : 'py-11'}>
        <div className="mx-auto max-w-7xl px-5">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[#E8D9CA] pb-4">
            <div>
              <span
                className="text-xs font-semibold tracking-wider uppercase"
                style={{ color: accentColor }}
              >
                {eyebrow}
              </span>
              <h2 className="mt-1 font-serif text-2xl font-bold text-[#3F2722] sm:text-3xl">
                {title}
              </h2>
              <p className="mt-1 text-sm text-[#7D6056]">{subtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => onGoToProducts({ tag: filterTag })}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DEC7B2] bg-white px-4 py-2 text-xs font-semibold text-[#5C3D35] transition hover:border-[#C87D55] hover:bg-[#C87D55] hover:text-white"
            >
              Xem tất cả
              <ArrowRightOutlined />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.slice(0, 4).map((product) => (
              <CakeShapedCard
                key={product.id}
                product={product}
                onViewDetail={onSelectProduct}
                onAddToCart={(p) => onAddToCart(p, 1)}
              />
            ))}
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="pb-12">
      {/* THANH THÔNG BÁO LỄ HỘI (KHI ADMIN BẬT) */}
      {bannerConfig?.showAnnouncement && bannerConfig?.festivalAnnouncement && (
        <div
          className="px-4 py-2 text-center text-xs font-semibold shadow-2xs sm:text-sm"
          style={{
            backgroundColor: bannerConfig.announcementBg || '#4A2C2A',
            color: bannerConfig.announcementTextColor || '#FFF7EE',
          }}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2">
            <span>{bannerConfig.festivalAnnouncement}</span>
          </div>
        </div>
      )}

      {/* KHU VỰC MỞ ĐẦU: BANNER ẢNH BÁNH / LỄ HỘI + BẢNG CHỌN NHANH THỰC ĐƠN */}
      <section className="mx-auto max-w-7xl px-5 pt-6">
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 xl:col-span-9">
            <CakeStripBanner
              variant="home"
              promoSlides={activeSlides}
              intervalMs={7000}
              onPromoAction={handleBannerTarget}
              onCakeClick={onSelectProduct}
            />
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#EAD9C8] bg-white p-6 shadow-[0_4px_20px_rgba(63,39,34,0.05)] lg:col-span-4 xl:col-span-3">
            <div>
              <span
                className="inline-block rounded-md px-2.5 py-1 text-[11px] font-semibold"
                style={{ backgroundColor: `${sideAccent}18`, color: sideAccent }}
              >
                {sideCard.badge}
              </span>
              <h2 className="mt-3 font-serif text-xl leading-snug font-bold text-[#3F2722]">
                {sideCard.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#7D6056]">{sideCard.desc}</p>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleBannerTarget(sideCard.primaryTargetTag || 'all')}
                style={{ backgroundColor: sideAccent }}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90"
              >
                <span>
                  {sideCard.primaryCtaLabel || 'Xem thực đơn'}
                  {sideCard.primaryTargetTag === 'all' &&
                    ` (${highlights.totalCatalogCount > 0 ? `${highlights.totalCatalogCount}+` : '100+'} mẫu)`}
                </span>
                <ArrowRightOutlined />
              </button>

              {sideCard.secondaryCtaLabel && (
                <button
                  type="button"
                  onClick={() => handleBannerTarget(sideCard.secondaryTargetTag || 'sale')}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#EAD9C8] bg-[#FAF6F2] px-4 py-2.5 text-xs font-semibold text-[#5C3D35] transition hover:border-[#C87D55] hover:text-[#C87D55]"
                >
                  <span>{sideCard.secondaryCtaLabel}</span>
                  <ArrowRightOutlined />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dải chọn nhanh theo nhóm */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {QUICK_CATEGORIES.map((item) => (
            <button
              key={item.tag}
              type="button"
              onClick={() => onGoToProducts({ tag: item.tag })}
              className="group cursor-pointer rounded-xl border border-[#EDE0D4] bg-white px-4 py-3 text-left transition hover:border-[#C87D55] hover:shadow-xs"
            >
              <div className="text-sm font-semibold text-[#3F2722] transition-colors group-hover:text-[#C87D55]">
                {item.label}
              </div>
              <div className="mt-0.5 text-xs text-[#8C6B5E]">{item.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {/* NỘI DUNG CHÍNH: BÁNH HOT, KHUYẾN MÃI & BÁNH MỚI */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24">
          <Spin size="large" />
          <p className="mt-4 text-sm text-[#7A5B50]">
            Đang tải thực đơn bánh tươi hôm nay...
          </p>
        </div>
      ) : (
        <>
          {renderSection({
            eyebrow: 'Được yêu thích nhất',
            title: 'Bánh Đang Hot',
            subtitle: 'Những mẫu bánh được khách hàng đặt nhiều nhất trong tuần',
            accentColor: '#C53048',
            products: highlights.hotProducts,
            filterTag: 'hot',
          })}

          {renderSection({
            eyebrow: 'Ưu đãi ngọt ngào',
            title: 'Bánh Đang Khuyến Mãi',
            subtitle: 'Giảm giá trực tiếp trên các mẫu bánh tươi làm mới trong ngày',
            accentColor: '#B26943',
            products: highlights.saleProducts,
            filterTag: 'sale',
            tintedBg: true,
          })}

          {renderSection({
            eyebrow: 'Vừa cập nhật',
            title: 'Bánh Mới Ra Lò',
            subtitle: 'Các hương vị và thiết kế mới nhất tại LH Bakery',
            accentColor: '#2F7A4D',
            products: highlights.newProducts,
            filterTag: 'new',
          })}
        </>
      )}

      {/* CAM KẾT CỬA HÀNG */}
      <section className="mx-auto mt-4 max-w-7xl px-5">
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#EAD9C8] bg-white p-6 sm:grid-cols-3 sm:divide-x sm:divide-[#F0E4D8]">
          <div className="sm:pr-6">
            <div className="text-sm font-bold text-[#3F2722]">Làm tươi mỗi sáng</div>
            <p className="mt-1 text-xs leading-relaxed text-[#7D6056]">
              Không dùng bánh tồn qua ngày, cốt bánh bông lan mềm ẩm và kem tươi ít ngọt.
            </p>
          </div>
          <div className="sm:px-6">
            <div className="text-sm font-bold text-[#3F2722]">Nhận thiết kế theo mẫu</div>
            <p className="mt-1 text-xs leading-relaxed text-[#7D6056]">
              Tùy chọn kích thước, màu kem, lời chúc và gửi ảnh mẫu để tiệm báo giá riêng.
            </p>
          </div>
          <div className="sm:pl-6">
            <div className="text-sm font-bold text-[#3F2722]">Giao lạnh tận nơi</div>
            <p className="mt-1 text-xs leading-relaxed text-[#7D6056]">
              Miễn phí giao tại Thủ Dầu Một, Thuận An, Tân Uyên, Củ Chi và giao nhanh TP.HCM.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
