import { EyeOutlined, ShoppingCartOutlined } from '@ant-design/icons';

export default function CakeShapedCard({ product, onViewDetail, onAddToCart }) {
  const stock = typeof product.stock === 'number' ? product.stock : 0;
  const isOutOfStock = stock <= 0;

  const badgeBg = product.isSale
    ? 'bg-[#D9384D]'
    : product.isHot
      ? 'bg-[#E06324]'
      : 'bg-[#2F7A4D]';

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-[#EDE0D4] bg-white shadow-[0_2px_10px_rgba(63,39,34,0.05)] transition-all duration-200 ${
        isOutOfStock
          ? 'opacity-85'
          : 'hover:-translate-y-1 hover:border-[#DEC6B0] hover:shadow-[0_10px_24px_rgba(63,39,34,0.1)]'
      }`}
    >
      {/* Ảnh sản phẩm */}
      <div
        onClick={() => onViewDetail(product)}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#FAF4ED]"
      >
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`h-full w-full object-cover transition-transform duration-300 ${
            isOutOfStock ? 'grayscale-[40%] opacity-75' : 'group-hover:scale-105'
          }`}
        />

        {!isOutOfStock && product.badge && (
          <span
            className={`absolute top-3 left-3 rounded-md px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase shadow-xs ${badgeBg}`}
          >
            {product.badge}
          </span>
        )}

        {isOutOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#3F2722]/35">
            <span className="rounded-lg bg-[#3F2722]/90 px-3.5 py-1.5 text-xs font-semibold text-white">
              Tạm hết hàng
            </span>
          </div>
        )}
      </div>

      {/* Thông tin sản phẩm */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          {product.categoryLabel && (
            <div className="mb-1 text-[11px] font-medium text-[#9A7A6D]">
              {product.categoryLabel}
            </div>
          )}

          <h3
            onClick={() => onViewDetail(product)}
            title={product.name}
            className="line-clamp-2 min-h-[42px] cursor-pointer text-[15px] leading-snug font-semibold text-[#3F2722] transition-colors hover:text-[#C87D55]"
          >
            {product.name}
          </h3>

          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="font-price text-lg font-bold text-[#C53048]">
              {product.priceText}
            </span>
            {product.isSale && product.originalPriceText && (
              <span className="font-price text-xs text-[#9A7A6D] line-through">
                {product.originalPriceText}
              </span>
            )}
          </div>

          <div className="mt-2">
            {isOutOfStock ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C7A74]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B0A19B]" />
                Hết hàng
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  stock <= 2 ? 'text-[#C85A17]' : 'text-[#2F7A4D]'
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
        </div>

        {/* Nút thao tác */}
        <div className="mt-4 flex items-center gap-2 border-t border-[#F4ECE3] pt-3">
          <button
            type="button"
            onClick={() => onViewDetail(product)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E2CFC0] bg-white px-3 py-2 text-xs font-semibold text-[#5C3933] transition hover:border-[#C87D55] hover:bg-[#FAF4ED]"
          >
            <EyeOutlined />
            Chi tiết
          </button>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => !isOutOfStock && onAddToCart(product)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              isOutOfStock
                ? 'cursor-not-allowed bg-[#E5DDD7] text-[#8C7A74]'
                : 'cursor-pointer bg-[#C87D55] text-white hover:bg-[#B26943]'
            }`}
          >
            <ShoppingCartOutlined />
            {isOutOfStock ? 'Hết hàng' : 'Đặt bánh'}
          </button>
        </div>
      </div>
    </article>
  );
}
