import { useEffect, useState } from 'react';
import { Modal, Spin, Button, Tag, InputNumber } from 'antd';
import { ShoppingCartOutlined } from '@ant-design/icons';
import { productApi } from '../../api/productApi';

export default function CakeDetailModal({ product, open, onClose, onAddToCart }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeImage, setActiveImage] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!open || !product) return;
    setActiveImage(product.image);
    setQty(1);
    setSelectedVariant('');
    setDetail(null);

    if (!product.sourceUrl) return;
    setLoading(true);
    productApi
      .getProductDetail(product.sourceUrl)
      .then((res) => {
        const d = res.data.product;
        setDetail(d);
        if (d.images?.length) setActiveImage(d.images[0]);
        if (d.variants?.length) setSelectedVariant(d.variants[0]);
      })
      .catch(() => {
        setDetail({
          name: product.name,
          priceText: product.priceText,
          stock: product.stock,
          description:
            'Bánh kem tươi được chế biến mỗi ngày tại LH Bakery với nguyên liệu chọn lọc, cốt bánh mềm mịn và lớp kem béo nhẹ.',
          images: [product.image],
          variants: [],
        });
      })
      .finally(() => setLoading(false));
  }, [open, product]);

  if (!product) return null;

  const images = detail?.images?.length ? detail.images : [product.image];
  const stock =
    typeof detail?.stock === 'number'
      ? detail.stock
      : typeof product.stock === 'number'
        ? product.stock
        : 0;
  const isOutOfStock = stock <= 0;

  const handleAdd = () => {
    if (isOutOfStock) return;
    onAddToCart(
      {
        ...product,
        stock,
        name: selectedVariant ? `${product.name} (${selectedVariant})` : product.name,
      },
      Math.min(qty, stock)
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={720}
      styles={{ body: { padding: '8px 4px' } }}
      title={
        <span className="font-serif text-xl font-bold text-[#4A2C2A]">
          Chi tiết bánh • LH Bakery
        </span>
      }
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center py-14">
          <Spin size="large" />
          <p className="mt-3 text-sm text-[#8C6B5E]">Đang đồng bộ thông tin chi tiết chiếc bánh...</p>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Cột ảnh */}
          <div>
            <div className="overflow-hidden rounded-3xl border-2 border-[#EFE0D1] bg-[#FCF7F1]">
              <img
                src={activeImage || product.image}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="h-72 w-full object-cover"
              />
            </div>

            {images.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {images.slice(0, 5).map((imgUrl) => (
                  <button
                    key={imgUrl}
                    type="button"
                    onClick={() => setActiveImage(imgUrl)}
                    className={`h-14 w-14 cursor-pointer overflow-hidden rounded-xl border-2 transition ${
                      activeImage === imgUrl ? 'border-[#C87D55]' : 'border-[#EFE0D1] opacity-75'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Cột thông tin */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Tag color="#FBE9EC" style={{ color: '#C84357', border: 'none', borderRadius: 999 }}>
                  {product.categoryLabel || 'LH Bakery'}
                </Tag>
                {detail?.sku && (
                  <span className="text-xs text-[#9B7B6F]">Mã: {detail.sku}</span>
                )}
              </div>

              <h2 className="mt-2 font-serif text-2xl font-bold text-[#4A2C2A]">
                {detail?.name || product.name}
              </h2>

              {/* Giá + tình trạng tồn kho */}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <div className="font-price text-3xl font-bold italic text-[#C53048]">
                  {detail?.priceText || product.priceText}
                </div>
                {isOutOfStock ? (
                  <Tag color="default" style={{ borderRadius: 999, fontWeight: 600 }}>
                    Hết bánh
                  </Tag>
                ) : (
                  <Tag
                    color={stock <= 2 ? 'orange' : 'green'}
                    style={{ borderRadius: 999, fontWeight: 600 }}
                  >
                    Còn {stock} bánh tại tiệm
                  </Tag>
                )}
              </div>

              {detail?.variants?.length > 0 && (
                <div className="mt-4">
                  <div className="mb-1.5 text-xs font-semibold text-[#6E4D42]">
                    Kích thước / Tùy chọn:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detail.variants.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition ${
                          selectedVariant === v
                            ? 'border-[#C87D55] bg-[#C87D55] text-white'
                            : 'border-[#E2CCB9] bg-[#FCF7F1] text-[#4A2C2A]'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4">
                <div className="mb-1 text-xs font-semibold text-[#6E4D42]">Mô tả chi tiết:</div>
                <p className="max-h-36 overflow-y-auto text-sm leading-relaxed text-[#6E5349]">
                  {detail?.description}
                </p>
              </div>
            </div>

            {/* Số lượng + nút đặt bánh */}
            <div className="mt-5 flex items-center gap-3 border-t border-[#F0E3D6] pt-4">
              <InputNumber
                min={1}
                max={Math.max(1, stock)}
                disabled={isOutOfStock}
                value={isOutOfStock ? 0 : Math.min(qty, stock)}
                onChange={(v) => setQty(v || 1)}
                size="large"
              />
              <Button
                type="primary"
                size="large"
                disabled={isOutOfStock}
                icon={<ShoppingCartOutlined />}
                onClick={handleAdd}
                className="!h-11 !flex-1 !rounded-full !font-semibold"
              >
                {isOutOfStock ? 'Tạm hết bánh' : 'Thêm vào giỏ bánh'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}