import { useEffect, useState, useCallback } from 'react';
import { Button, Tag, Empty, Spin, message } from 'antd';
import { ReloadOutlined, HighlightOutlined, RetweetOutlined } from '@ant-design/icons';
import { customCakeApi } from '../api/customCakeApi';
import { orderApi } from '../api/orderApi';

export default function SavedCustomCakesPage({ onReorderCustom, onGoCustomCake }) {
  const [designs, setDesigns] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadCustomDesigns = useCallback(async () => {
    setLoading(true);
    try {
      const [directRes, ordersRes] = await Promise.all([
        customCakeApi.getMyOrders().catch(() => ({ data: { orders: [] } })),
        orderApi.getMyOrders().catch(() => ({ data: { orders: [] } })),
      ]);

      const directList = (directRes.data?.orders || []).map((c) => ({
        key: `direct-${c.id}`,
        referenceImage: c.referenceImage || '',
        cakeType: c.cakeType,
        size: c.size,
        color: c.color,
        inscription: c.inscription || '',
        otherNotes: c.otherNotes || '',
        desiredPrice: c.finalPrice || c.desiredPrice || 300000,
        status: c.status,
        createdAt: c.createdAt,
      }));

      const cartCustomList = [];
      (ordersRes.data?.orders || []).forEach((o) => {
        (o.items || [])
          .filter((it) => it.isCustom)
          .forEach((it) => {
            const specs = it.customSpecs || {};
            cartCustomList.push({
              key: `cart-${it.id}`,
              referenceImage: it.productImg || '',
              cakeType: specs.cakeType || it.productName,
              size: specs.size || '16cm (Tiêu chuẩn - 4 đến 6 người)',
              color: specs.color || 'Hồng Pastel',
              inscription: specs.inscription === 'Không ghi chữ' ? '' : specs.inscription || '',
              otherNotes: specs.otherNotes === 'Không có' ? '' : specs.otherNotes || '',
              desiredPrice: it.unitPrice || 300000,
              status: o.status,
              createdAt: o.createdAt,
            });
          });
      });

      const merged = [...directList, ...cartCustomList].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );
      setDesigns(merged);
    } catch (_) {
      message.error('Không thể tải bộ sưu tập bánh Custom của bạn.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomDesigns();
  }, [loadCustomDesigns]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#4A2C2A]">
            Bộ Sưu Tập Bánh Custom Của Bạn
          </h1>
          <p className="mt-0.5 text-xs text-[#7A5B50]">
            Lưu lại toàn bộ kiểu bánh bạn đã thiết kế để dễ dàng đặt lại nhanh chỉ với 1 chạm
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={<ReloadOutlined />} onClick={loadCustomDesigns} className="!rounded-full">
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<HighlightOutlined />}
            onClick={onGoCustomCake}
            className="!rounded-full"
          >
            Thiết kế mẫu mới
          </Button>
        </div>
      </div>

      {designs.length === 0 ? (
        <div className="rounded-2xl border border-[#EFE1D3] bg-white py-12 text-center">
          <Empty description="Bạn chưa có mẫu bánh thiết kế nào được lưu." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {designs.map((d) => (
            <div
              key={d.key}
              className="flex flex-col justify-between rounded-2xl border border-[#EFE1D3] bg-white p-4 shadow-2xs"
            >
              <div className="flex items-start gap-3.5">
                {d.referenceImage ? (
                  <img
                    src={d.referenceImage}
                    alt={d.cakeType}
                    className="h-24 w-24 shrink-0 rounded-xl border border-[#EFE1D3] object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-[#FCF7F1] text-center font-serif text-xs font-bold text-[#8C6B5E]">
                    {d.color}
                  </div>
                )}

                <div className="min-w-0 flex-1 text-xs text-[#5C3D35]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="font-serif text-base text-[#4A2C2A]">{d.cakeType}</strong>
                    <Tag color="gold" style={{ margin: 0 }}>
                      {d.status}
                    </Tag>
                  </div>
                  <div className="mt-1">Kích thước: <strong>{d.size}</strong></div>
                  <div>Màu chủ đạo: <strong>{d.color}</strong></div>
                  <div>Chữ trên bánh: <strong>{d.inscription || 'Không ghi chữ'}</strong></div>
                  {d.otherNotes && (
                    <div className="line-clamp-2 text-[#7A5B50]">Ghi chú: {d.otherNotes}</div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#F4E9DE] pt-3">
                <div>
                  <div className="text-[11px] text-[#9A7A6D]">
                    {new Date(d.createdAt).toLocaleDateString('vi-VN')}
                  </div>
                  <strong className="font-price text-lg italic text-[#C53048]">
                    {Number(d.desiredPrice || 0).toLocaleString('vi-VN')} ₫
                  </strong>
                </div>

                <Button
                  type="primary"
                  icon={<RetweetOutlined />}
                  onClick={() => onReorderCustom(d)}
                  className="!rounded-full !font-semibold"
                >
                  Đặt lại kiểu này
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}