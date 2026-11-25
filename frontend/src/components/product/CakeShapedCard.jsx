import { EyeOutlined, ShoppingCartOutlined } from '@ant-design/icons';

export default function CakeShapedCard({ product, onViewDetail, onAddToCart }) {
  const stock = typeof product.stock === 'number' ? product.stock : 0;
  const isOutOfStock = stock <= 0;

  const badgeBg = product.isSale
    ? 'bg-[#D9384D]'
    : product.isHot
      ? 'bg-gradient-to-r from-[#E65C00] to-[#E0485C]'
      : 'bg-[#2F7A4D]';

  return (
    <article
      className={`group relative mx-auto flex w-full max-w-[300px] flex-col items-center pt-5 transition-transform duration-300 ${
        isOutOfStock ? 'opacity-90' : 'hover:-translate-y-2'
      }`}
    >
      {/* 1. ĐỈNH BÁNH: Nhãn HOT / -XX% / NEW hoặc Quả dâu tây */}
      <div className="relative z-20 -mb-3 flex items-end justify-center gap-1.5">
        <span className="h-4 w-5 rounded-t-full rounded-b-md border border-[#EED8C5] bg-gradient-to-b from-white to-[#FAE9D8] shadow-xs" />
        <span className="h-5 w-6 rounded-t-full rounded-b-md border border-[#EED8C5] bg-gradient-to-b from-white to-[#FAE9D8] shadow-xs" />

        <div className="relative -mb-0.5 flex flex-col items-center">
          {isOutOfStock ? (
            <span className="mb-1 rounded-full bg-[#6E5C57] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#FFF7EE] uppercase shadow-sm">
              Hết bánh
            </span>
          ) : product.badge ? (
            <span
              className={`mb-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase shadow-sm ${badgeBg}`}
            >
              {product.badge}
            </span>
          ) : (
            <div className="relative flex items-center justify-center">
              <span className="absolute -top-1.5 -left-1.5 h-2.5 w-3.5 -rotate-30 rounded-full bg-[#4F8A5B]" />
              <span className="absolute -top-1.5 -right-1.5 h-2.5 w-3.5 rotate-30 rounded-full bg-[#5EA06C]" />
              <span className="h-6 w-5 rounded-t-full rounded-b-[45%] bg-gradient-to-b from-[#FF5E73] to-[#C92A3E] shadow-sm" />
            </div>
          )}
        </div>

        <span className="h-5 w-6 rounded-t-full rounded-b-md border border-[#EED8C5] bg-gradient-to-b from-white to-[#FAE9D8] shadow-xs" />
        <span className="h-4 w-5 rounded-t-full rounded-b-md border border-[#EED8C5] bg-gradient-to-b from-white to-[#FAE9D8] shadow-xs" />
      </div>

      {/* 2. TẦNG TRÊN CHIẾC BÁNH (Ảnh sản phẩm) */}
      <div
        onClick={() => onViewDetail(product)}
        className="relative z-10 w-[82%] cursor-pointer overflow-hidden rounded-t-[36px] rounded-b-[14px] border-2 border-[#EED8C5] bg-gradient-to-b from-[#FFFDF9] to-[#FCF1E6] pt-6 pb-3 shadow-[0_8px_20px_rgba(74,44,42,0.08)]"
      >
        <svg
          viewBox="0 0 260 36"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 left-0 h-8 w-full"
        >
          <path
            d="M0,0 L260,0 L260,15 Q244,32 228,16 Q212,6 196,22 Q180,34 162,15 Q145,5 130,24 Q114,35 96,15 Q78,6 62,22 Q45,34 28,16 Q14,6 0,18 Z"
            fill={isOutOfStock ? '#E7DDD8' : '#F7C7D0'}
          />
        </svg>

        <div className="relative mx-auto mt-2 flex h-40 w-40 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#FFFBF7] shadow-inner">
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover transition-transform duration-500 ${
              isOutOfStock ? 'grayscale-[45%] opacity-70' : 'group-hover:scale-110'
            }`}
          />

          {isOutOfStock && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#4A2C2A]/35 backdrop-blur-[1px]">
              <span className="rounded-full border border-white/60 bg-[#4A2C2A]/85 px-3.5 py-1 font-serif text-xs font-bold tracking-wide text-[#FFF7EE]">
                Hết bánh
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 3. ĐƯỜNG KEM BẮT SÒ NỐI GIỮA 2 TẦNG */}
      <div className="relative z-20 -my-2 flex w-[88%] justify-center gap-1">
        {Array.from({ length: 11 }).map((_, idx) => (
          <span
            key={idx}
            className="h-3.5 w-4 rounded-full border border-[#E7CBB1] bg-gradient-to-b from-white to-[#F8E4D0] shadow-xs"
          />
        ))}
      </div>

      {/* 4. TẦNG DƯỚI CHIẾC BÁNH (Tên bánh, Giá, Tồn kho & Nút) */}
      <div className="relative z-10 w-[96%] overflow-hidden rounded-t-[26px] rounded-b-[20px] border-2 border-[#E7CBB1] bg-gradient-to-b from-[#FFFDF9] via-[#FDF4EA] to-[#F7E5D3] px-4 pt-6 pb-4 text-center shadow-[0_14px_28px_rgba(74,44,42,0.12)]">
        <svg
          viewBox="0 0 300 28"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 left-0 h-6 w-full"
        >
          <path
            d="M0,0 L300,0 L300,11 Q282,26 264,12 Q245,4 226,18 Q206,27 186,11 Q166,4 148,19 Q128,27 108,11 Q88,4 70,18 Q50,27 32,12 Q16,4 0,14 Z"
            fill="#EBD0B8"
          />
        </svg>

        <h3
          onClick={() => onViewDetail(product)}
          title={product.name}
          className="line-clamp-2 min-h-[42px] cursor-pointer font-serif text-[15px] leading-snug font-bold text-[#4A2C2A] transition hover:text-[#C87D55]"
        >
          {product.name}
        </h3>

        {/* Giá bánh + giá gốc nếu đang khuyến mãi */}
        <div className="mt-2 flex flex-col items-center justify-center">
          <span className="font-price inline-block rounded-full border border-[#F3D0D8] bg-[#FFF5F7]/90 px-4 py-0.5 text-[21px] leading-tight font-bold italic text-[#C53048] shadow-2xs">
            {product.priceText}
          </span>
          {product.isSale && product.originalPriceText && (
            <span className="font-price mt-0.5 text-sm text-[#9A7A6D] line-through">
              {product.originalPriceText}
            </span>
          )}
        </div>

        {/* Số lượng tồn kho */}
        <div className="mt-2 flex justify-center">
          {isOutOfStock ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE7E4] px-3 py-0.5 text-[11px] font-semibold text-[#7A6660]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#9A8781]" />
              Hết bánh
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-semibold ${
                stock <= 2
                  ? 'bg-[#FFF0E6] text-[#C85A17]'
                  : 'bg-[#EDF7EF] text-[#2F7A4D]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  stock <= 2 ? 'bg-[#E67E22]' : 'bg-[#2F7A4D]'
                }`}
              />
              {stock <= 2 ? `Chỉ còn ${stock} bánh` : `Còn ${stock} bánh`}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => onViewDetail(product)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#DFC3AB] bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#5C3933] transition hover:border-[#C87D55] hover:bg-[#FCF2E8]"
          >
            <EyeOutlined />
            Chi tiết
          </button>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => !isOutOfStock && onAddToCart(product)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              isOutOfStock
                ? 'cursor-not-allowed bg-[#D8CCC6] text-[#7D6C66]'
                : 'cursor-pointer bg-[#C87D55] text-white shadow-xs hover:bg-[#B26943]'
            }`}
          >
            <ShoppingCartOutlined />
            {isOutOfStock ? 'Hết bánh' : 'Đặt bánh'}
          </button>
        </div>
      </div>

      {/* 5. ĐĨA SỨ & CHÂN ĐẾ */}
      <div className="relative z-0 -mt-1.5 flex w-full flex-col items-center">
        <div className="h-3.5 w-full rounded-full border border-[#DEC5AF] bg-gradient-to-r from-[#EEDCC9] via-white to-[#EEDCC9] shadow-sm" />
        <div className="h-3 w-12 bg-gradient-to-r from-[#DFC5AE] via-[#F7EFE6] to-[#DFC5AE]" />
        <div className="h-2.5 w-28 rounded-t-full rounded-b-md border border-[#DEC5AF] bg-gradient-to-r from-[#E8D2BE] via-white to-[#E8D2BE] shadow-xs" />
      </div>
    </article>
  );
}