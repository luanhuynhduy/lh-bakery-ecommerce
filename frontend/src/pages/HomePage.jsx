import { useEffect, useState, useCallback } from 'react';
import { Spin, message } from 'antd';
import {
  FireOutlined,
  TagOutlined,
  StarOutlined,
  ArrowRightOutlined,
  GiftOutlined,
  CarOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { productApi } from '../api/productApi';
import CakeShapedCard from '../components/product/CakeShapedCard';
import CakeStripBanner from '../components/common/CakeStripBanner';

const PROMO_BANNERS = [
  {
    id: 'b1',
    badge: 'LH Bakery • Ưu đãi đặc biệt',
    title: 'Giảm đến 25% bộ sưu tập bánh kem tươi mỗi ngày',
    desc: 'Cốt bánh bông lan mềm ẩm kết hợp kem tươi nhập khẩu ít ngọt, tặng kèm nến nghệ thuật & thiệp chúc mừng theo yêu cầu.',
    ctaLabel: 'Khám phá ưu đãi',
    targetTag: 'sale',
    bgClass: 'from-[#FFF4EA] via-[#FDECEF] to-[#F7DEC8]',
  },
  {
    id: 'b2',
    badge: 'Bánh mới ra lò • Lắng nghe - Hoàn thiện',
    title: 'Hương vị bánh bắp & Cheese Cake thanh nhẹ chuẩn gu',
    desc: 'Mỗi chiếc bánh được hoàn thiện tỉ mỉ trước khi giao để giữ trọn độ xốp mềm và hương thơm vani tự nhiên.',
    ctaLabel: 'Xem bánh mới ngay',
    targetTag: 'new',
    bgClass: 'from-[#FCF5EB] via-[#F6ECE1] to-[#F4D9C6]',
  },
  {
    id: 'b3',
    badge: 'Đặt nhanh • Giao lạnh trong 2 giờ',
    title: 'Hơn 100 mẫu bánh sinh nhật & tiệc trà sẵn sàng phục vụ',
    desc: 'Tùy chọn viết chữ miễn phí lên mặt bánh và hộp quà cao cấp mang dấu ấn LH Bakery.',
    ctaLabel: 'Xem mẫu bánh bán chạy',
    targetTag: 'hot',
    bgClass: 'from-[#FDF0F3] via-[#FFF6EE] to-[#F7DFD2]',
  },
];

// Nút hình chiếc bánh kem có chữ "Tiếp tục" đặt ngay gần Banner
function ContinueCakeButton({ totalCount, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex cursor-pointer flex-col items-center transition-transform duration-300 hover:scale-105 active:scale-95"
      title="Nhấn để sang Trang Sản phẩm"
    >
      {/* Quả dâu & 2 bông kem đỉnh bánh */}
      <div className="relative z-20 -mb-2.5 flex items-end gap-1.5">
        <span className="h-4 w-5 rounded-t-full rounded-b-md border border-[#EED8C5] bg-gradient-to-b from-white to-[#FAE9D8]" />
        <div className="relative flex items-center justify-center">
          <span className="absolute -top-1.5 -left-1.5 h-2.5 w-3.5 -rotate-30 rounded-full bg-[#4F8A5B]" />
          <span className="absolute -top-1.5 -right-1.5 h-2.5 w-3.5 rotate-30 rounded-full bg-[#5EA06C]" />
          <span className="h-6 w-5 rounded-t-full rounded-b-[45%] bg-gradient-to-b from-[#FF5E73] to-[#C92A3E] shadow-sm" />
        </div>
        <span className="h-4 w-5 rounded-t-full rounded-b-md border border-[#EED8C5] bg-gradient-to-b from-white to-[#FAE9D8]" />
      </div>

      {/* Thân chiếc bánh chứa chữ "Tiếp tục" */}
      <div className="relative z-10 w-52 overflow-hidden rounded-t-[30px] rounded-b-[18px] border-2 border-[#E3C1A3] bg-gradient-to-b from-[#FFFDF9] via-[#FDF2E6] to-[#F6DFC7] px-5 pt-7 pb-4 text-center shadow-[0_14px_30px_rgba(74,44,42,0.16)] transition-shadow group-hover:shadow-[0_18px_36px_rgba(200,125,85,0.32)]">
        {/* Kem dâu chảy phía trên */}
        <svg
          viewBox="0 0 220 34"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 left-0 h-7 w-full"
        >
          <path
            d="M0,0 L220,0 L220,14 Q202,30 184,15 Q166,5 148,21 Q130,32 110,14 Q90,5 72,21 Q54,32 36,15 Q18,5 0,16 Z"
            fill="#F7C7D0"
          />
        </svg>

        <div className="relative flex items-center justify-center gap-2 font-serif text-xl font-bold text-[#4A2C2A] transition group-hover:text-[#C84357]">
          <span>Tiếp tục</span>
          <ArrowRightOutlined className="text-base transition-transform duration-300 group-hover:translate-x-1.5" />
        </div>
        <div className="mt-1 text-[11px] font-semibold text-[#8C6B5E]">
          Xem kho {totalCount > 0 ? `${totalCount}+` : '100+'} sản phẩm bánh
        </div>
      </div>

      {/* Đĩa sứ nhỏ dưới đáy chiếc bánh nút bấm */}
      <div className="-mt-1 h-3 w-58 rounded-full border border-[#DEC5AF] bg-gradient-to-r from-[#EAD5C0] via-white to-[#EAD5C0] shadow-sm" />
    </button>
  );
}

export default function HomePage({ onSelectProduct, onAddToCart, onGoToProducts }) {
  const [loading, setLoading] = useState(true);
  const [highlights, setHighlights] = useState({
    totalCatalogCount: 0,
    hotProducts: [],
    saleProducts: [],
    newProducts: [],
  });

  const fetchHighlights = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      const { data } = await productApi.getHighlights(refresh);
      setHighlights({
        totalCatalogCount: data.totalCatalogCount || 0,
        hotProducts: data.hotProducts || [],
        saleProducts: data.saleProducts || [],
        newProducts: data.newProducts || [],
      });
    } catch (err) {
      message.error(err.response?.data?.message || 'Không tải được dữ liệu bánh nổi bật.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHighlights(false);
  }, [fetchHighlights]);

  const renderSection = ({ title, subtitle, icon, accentColor, products, filterTag }) => {
    if (!products.length) return null;
    return (
      <section className="mx-auto max-w-7xl px-5 py-9">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#EFE1D3] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full text-sm text-white shadow-xs"
                style={{ backgroundColor: accentColor }}
              >
                {icon}
              </span>
              <h2 className="font-serif text-2xl font-bold text-[#4A2C2A] sm:text-3xl">{title}</h2>
            </div>
            <p className="mt-1 text-sm text-[#8C6B5E]">{subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => onGoToProducts({ tag: filterTag })}
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DFC7B2] bg-white px-4 py-2 text-xs font-semibold text-[#5C3D35] transition hover:border-[#C87D55] hover:bg-[#C87D55] hover:text-white"
          >
            Xem thêm tại Trang Sản phẩm
            <ArrowRightOutlined />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {products.slice(0, 4).map((product) => (
            <CakeShapedCard
              key={product.id}
              product={product}
              onViewDetail={onSelectProduct}
              onAddToCart={(p) => onAddToCart(p, 1)}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="pb-14">
      {/* BANNER QUẢNG CÁO LH BAKERY + NÚT CHIẾC BÁNH "TIẾP TỤC" */}
      <section className="mx-auto max-w-7xl px-5 pt-6">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Cột trái: Slider Banner quảng cáo */}
          {/* Cột trái: Dải ảnh bánh random sắc nét (tự đổi mỗi 7s) */}
          <div className="lg:col-span-9">
            <CakeStripBanner
              variant="home"
              promoSlides={PROMO_BANNERS}
              intervalMs={7000}
              onPromoAction={(tag) => onGoToProducts({ tag })}
              onCakeClick={onSelectProduct}
            />
          </div>

          {/* Cột phải gần Banner: Hình chiếc bánh có chữ "Tiếp tục" */}
          <div className="flex flex-col items-center justify-center rounded-[28px] border border-dashed border-[#E4C9B1] bg-gradient-to-b from-[#FFFBF6] to-[#FAF0E5] px-5 py-6 text-center lg:col-span-3 lg:min-h-[290px]">
            <span className="mb-3 text-[11px] font-semibold tracking-widest text-[#9A7465] uppercase">
              Vào thế giới bánh kem
            </span>
            <ContinueCakeButton
              totalCount={highlights.totalCatalogCount}
              onClick={() => onGoToProducts({ tag: 'all' })}
            />
          </div>
        </div>

      </section>

      {/* NỘI DUNG CHÍNH: CHỈ HIỂN THỊ BÁNH HOT, KHUYẾN MÃI & BÁNH MỚI */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24">
          <Spin size="large" />
          <p className="mt-4 font-serif text-base text-[#7A5B50]">
            Đang tuyển chọn những chiếc bánh nổi bật nhất của LH Bakery...
          </p>
        </div>
      ) : (
        <>
          {renderSection({
            title: 'Bánh Đang Hot',
            subtitle: 'Những mẫu bánh được khách hàng LH Bakery yêu thích và đặt nhiều nhất tuần này',
            icon: <FireOutlined />,
            accentColor: '#E0485C',
            products: highlights.hotProducts,
            filterTag: 'hot',
          })}

          {renderSection({
            title: 'Bánh Đang Khuyến Mãi',
            subtitle: 'Săn ưu đãi ngọt ngào lên đến 25% — số lượng bánh tươi trong ngày có hạn',
            icon: <TagOutlined />,
            accentColor: '#C87D55',
            products: highlights.saleProducts,
            filterTag: 'sale',
          })}

          {renderSection({
            title: 'Bánh Mới Ra Lò',
            subtitle: 'Các thiết kế và hương vị mới nhất vừa cập nhật lên kệ LH Bakery',
            icon: <StarOutlined />,
            accentColor: '#2F7A4D',
            products: highlights.newProducts,
            filterTag: 'new',
          })}
        </>
      )}
    </div>
  );
}