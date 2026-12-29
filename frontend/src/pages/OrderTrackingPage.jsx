import { useEffect, useState, useCallback } from 'react';
import { Steps, Tag, Button, Empty, Spin, Modal, Input, Rate, Tabs, Badge, message } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CarOutlined,
  InboxOutlined,
  ReloadOutlined,
  ArrowLeftOutlined,
  CloseCircleOutlined,
  StarOutlined,
} from '@ant-design/icons';
import { orderApi } from '../api/orderApi';

const getStepIndex = (order) => {
  if (order.status === 'PENDING_PAYMENT' || order.status === 'WAITING_SHOP_CONFIRM') return 0;
  if (['PENDING', 'CONFIRMED', 'PREPARING'].includes(order.status)) return 1;
  if (order.status === 'SHIPPING') return 2;
  if (['DELIVERED', 'COMPLETED'].includes(order.status)) return 3;
  return 0;
};

const renderOrderStatusTag = (order) => {
  if (order.status === 'CANCELLED') return <Tag color="red">Đã hủy</Tag>;
  if (order.status === 'PENDING_PAYMENT') return <Tag color="orange">Chờ duyệt chuyển khoản</Tag>;
  if (order.status === 'WAITING_SHOP_CONFIRM') return <Tag color="purple">Chờ shop xác nhận</Tag>;
  if (order.status === 'PENDING') return <Tag color="gold">Chờ chuẩn bị</Tag>;
  if (order.status === 'CONFIRMED') return <Tag color="cyan">Đã xác nhận</Tag>;
  if (order.status === 'PREPARING') return <Tag color="blue">Đang chuẩn bị bánh</Tag>;
  if (order.status === 'SHIPPING') return <Tag color="processing">Đang giao hàng</Tag>;
  if (order.status === 'DELIVERED') return <Tag color="lime">Đã giao hàng</Tag>;
  if (order.status === 'COMPLETED') return <Tag color="green">Hoàn tất</Tag>;
  return <Tag>{order.status}</Tag>;
};

export default function OrderTrackingPage({ onGoProducts }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState(null);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await orderApi.getMyOrders();
      setOrders(data.orders || []);
    } catch (_) {
      message.error('Không thể tải danh sách đơn hàng.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 20000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const handleConfirmReceived = async (orderId) => {
    setConfirmingId(orderId);
    try {
      const { data } = await orderApi.confirmReceived(orderId);
      message.success(data.message || 'Cảm ơn bạn đã xác nhận nhận hàng!');
      loadOrders();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xác nhận đã nhận hàng.');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleSubmitCancel = async () => {
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      message.warning('Vui lòng nhập lý do hủy đơn hàng.');
      return;
    }

    setCancelling(true);
    try {
      const { data } = await orderApi.cancelOrder(cancelTarget.id, cancelReason.trim());
      message.success(data.message);
      setCancelTarget(null);
      setCancelReason('');
      loadOrders();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể hủy đơn hàng.');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!reviewTarget) return;
    if (!reviewComment.trim()) {
      message.warning('Vui lòng nhập bình luận đánh giá của bạn.');
      return;
    }
    setSubmittingReview(true);
    try {
      const { data } = await orderApi.reviewOrder(reviewTarget.id, {
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      message.success(data.message);
      setReviewTarget(null);
      setReviewRating(5);
      setReviewComment('');
      loadOrders();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi đánh giá.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const inProgressOrders = orders.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status));
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');
  const cancelledOrders = orders.filter((o) => o.status === 'CANCELLED');

  const renderOrderList = (list, emptyText) => {
    if (list.length === 0) {
      return (
        <div className="rounded-2xl border border-[#EFE1D3] bg-white py-12 text-center">
          <Empty description={emptyText} />
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {list.map((order) => {
          const isBank = order.paymentMethod === 'BANK_TRANSFER';
          const isCancelled = order.status === 'CANCELLED';
          const canCancel = !['SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'].includes(order.status);
          const canConfirmReceived = isBank
            ? order.paymentStatus === 'PAID' && (order.status === 'SHIPPING' || order.status === 'DELIVERED')
            : order.status === 'SHIPPING';
          const waitingCodVerify = !isBank && order.status === 'DELIVERED' && order.paymentStatus !== 'PAID';
          const currentStep = getStepIndex(order);

          return (
            <div
              key={order.id}
              className="rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F4E9DE] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-serif text-base font-bold text-[#4A2C2A]">
                    Đơn #{order.orderCode}
                  </span>
                  <Tag color={isBank ? 'blue' : 'gold'}>
                    {isBank ? 'Chuyển khoản' : 'COD (Thanh toán khi nhận)'}
                  </Tag>
                  {renderOrderStatusTag(order)}
                  {order.paymentStatus === 'PAID' && !isCancelled && (
                    <Tag color="green">Đã thanh toán</Tag>
                  )}
                  {order.voucherCode && (
                    <Tag color="magenta">
                      Voucher {order.voucherCode} (-
                      {Number(order.discountAmount || 0).toLocaleString('vi-VN')} ₫)
                    </Tag>
                  )}
                </div>
                <span className="font-price text-lg font-bold italic text-[#C53048]">
                  {Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫
                </span>
              </div>

              {!isCancelled && (
                <div className="my-5">
                  <Steps
                    size="small"
                    current={currentStep}
                    items={[
                      {
                        title: isBank ? 'Chờ duyệt CK' : 'Đã đặt hàng',
                        icon: <ClockCircleOutlined />,
                      },
                      {
                        title: isBank ? 'Đã thanh toán' : 'Chuẩn bị bánh',
                        icon: <InboxOutlined />,
                      },
                      {
                        title: 'Đang giao hàng',
                        icon: <CarOutlined />,
                      },
                      {
                        title: 'Đã nhận hàng',
                        icon: <CheckCircleOutlined />,
                      },
                    ]}
                  />
                </div>
              )}

              {isCancelled && (
                <div className="my-3 rounded-xl border border-[#F5C6CB] bg-[#FFF5F5] p-3 text-xs text-[#A94442]">
                  <div>
                    <strong>Lý do hủy đơn:</strong> {order.cancelReason || 'Không có ghi chú'}
                  </div>
                  {isBank && (
                    <div className="mt-1 font-medium text-[#C87D55]">
                      Tiền chuyển khoản sẽ được hoàn lại vào tài khoản ngân hàng của bạn trong
                      khoảng 5–10 phút.
                    </div>
                  )}
                </div>
              )}

              {order.items?.length > 0 && (
                <div className="mb-3 space-y-1.5 rounded-xl bg-[#FCF7F1]/70 p-3 text-xs text-[#5C3D35]">
                  {order.items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        • {it.productName} × {it.quantity}
                      </span>
                      <span className="shrink-0 font-semibold text-[#4A2C2A]">
                        {Number(it.unitPrice * it.quantity).toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {order.isReviewed && (
                <div className="mb-3 rounded-xl border border-[#F5E0C3] bg-[#FFFBF2] p-3 text-xs text-[#5C3D35]">
                  <div className="flex items-center gap-2">
                    <strong className="text-[#4A2C2A]">Đánh giá của bạn:</strong>
                    <Rate disabled value={order.reviewRating || 5} style={{ fontSize: 13 }} />
                  </div>
                  <p className="mt-1 mb-0 text-[#6E4D42]">{order.reviewComment}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4E9DE] pt-3 text-xs text-[#5C3D35]">
                <div>
                  <div>
                    Người nhận: <strong>{order.recipientName}</strong> — {order.recipientPhone}
                  </div>
                  <div className="mt-0.5 text-[#7A5B50]">{order.deliveryAddress}</div>
                  <div className="mt-0.5 text-[11px] text-[#9A7A6D]">
                    Đặt lúc: {new Date(order.createdAt).toLocaleString('vi-VN')}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canConfirmReceived && (
                    <Button
                      type="primary"
                      loading={confirmingId === order.id}
                      onClick={() => handleConfirmReceived(order.id)}
                      className="!rounded-full !font-semibold"
                    >
                      {isBank ? 'Đã nhận được hàng' : 'Đã nhận hàng & thanh toán COD'}
                    </Button>
                  )}

                  {waitingCodVerify && (
                    <Tag color="blue" style={{ margin: 0, borderRadius: 999 }}>
                      Đã nhận hàng • Chờ cửa hàng đối soát COD
                    </Tag>
                  )}

                  {order.status === 'COMPLETED' && !order.isReviewed && (
                    <Button
                      type="primary"
                      icon={<StarOutlined />}
                      onClick={() => {
                        setReviewTarget(order);
                        setReviewRating(5);
                        setReviewComment('');
                      }}
                      className="!rounded-full !bg-[#D97706] !font-semibold"
                    >
                      Đánh giá đơn (+1 điểm)
                    </Button>
                  )}

                  {order.isReviewed && (
                    <Tag color="gold" style={{ margin: 0, borderRadius: 999 }}>
                      Đã đánh giá {order.reviewRating}★ (+1 điểm)
                    </Tag>
                  )}

                  {canCancel && (
                    <Button
                      danger
                      icon={<CloseCircleOutlined />}
                      onClick={() => {
                        setCancelTarget(order);
                        setCancelReason('');
                      }}
                      className="!rounded-full"
                    >
                      Hủy đơn
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  if (loading && orders.length === 0) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#4A2C2A]">Theo Dõi Đơn Hàng</h1>
          <p className="mt-0.5 text-xs text-[#7A5B50]">
            Cập nhật trạng thái thanh toán, vận chuyển và đánh giá tích điểm
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={<ReloadOutlined />} onClick={loadOrders} className="!rounded-full">
            Làm mới
          </Button>
          {onGoProducts && (
            <Button
              type="primary"
              icon={<ArrowLeftOutlined />}
              onClick={onGoProducts}
              className="!rounded-full"
            >
              Tiếp tục mua bánh
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[#EFE1D3] bg-white/70 p-4 shadow-2xs">
        <Tabs
          defaultActiveKey="in_progress"
          items={[
            {
              key: 'in_progress',
              label: (
                <Badge count={inProgressOrders.length} offset={[10, -2]} size="small">
                  <span className="font-semibold">
                    <CarOutlined className="mr-1.5" />
                    Đơn đang gửi / xử lý
                  </span>
                </Badge>
              ),
              children: renderOrderList(inProgressOrders, 'Không có đơn hàng nào đang xử lý hoặc đang giao.'),
            },
            {
              key: 'completed',
              label: (
                <span className="font-semibold">
                  <CheckCircleOutlined className="mr-1.5 text-[#2F7A4D]" />
                  Đơn đã nhận ({completedOrders.length})
                </span>
              ),
              children: renderOrderList(completedOrders, 'Bạn chưa có đơn hàng nào đã nhận.'),
            },
            {
              key: 'cancelled',
              label: (
                <span className="font-semibold">
                  <CloseCircleOutlined className="mr-1.5 text-[#C84357]" />
                  Đơn đã hủy ({cancelledOrders.length})
                </span>
              ),
              children: renderOrderList(cancelledOrders, 'Bạn chưa có đơn hàng nào bị hủy.'),
            },
          ]}
        />
      </div>

      {/* Modal hủy đơn */}
      <Modal
        open={Boolean(cancelTarget)}
        onCancel={() => {
          if (!cancelling) setCancelTarget(null);
        }}
        onOk={handleSubmitCancel}
        confirmLoading={cancelling}
        okText="Xác nhận hủy đơn"
        okButtonProps={{ danger: true }}
        cancelText="Đóng"
        centered
        title={
          <span className="font-serif text-lg font-bold text-[#4A2C2A]">
            Hủy đơn hàng #{cancelTarget?.orderCode}
          </span>
        }
      >
        <div className="space-y-3 pt-2">
          {cancelTarget?.paymentMethod === 'BANK_TRANSFER' && (
            <div className="rounded-xl border border-[#F5D6B8] bg-[#FFF8F0] p-3 text-xs text-[#8C5230]">
              Đơn này thanh toán qua chuyển khoản ngân hàng. Sau khi hủy, tiền sẽ được hoàn lại
              trong khoảng <strong>5–10 phút</strong>.
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5C3D35]">
              Lý do hủy đơn <span className="text-[#E0485C]">*</span>
            </label>
            <Input.TextArea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="VD: Đặt nhầm địa chỉ, muốn đổi mẫu bánh khác, thay đổi kế hoạch..."
            />
          </div>
        </div>
      </Modal>

      {/* Modal đánh giá */}
      <Modal
        open={Boolean(reviewTarget)}
        onCancel={() => {
          if (!submittingReview) setReviewTarget(null);
        }}
        onOk={handleSubmitReview}
        confirmLoading={submittingReview}
        okText="Gửi đánh giá (+1 điểm)"
        cancelText="Đóng"
        centered
        title={
          <span className="font-serif text-lg font-bold text-[#4A2C2A]">
            Đánh giá đơn hàng #{reviewTarget?.orderCode}
          </span>
        }
      >
        <div className="space-y-3 pt-2">
          <div className="rounded-xl bg-[#FFF8F0] p-3 text-xs text-[#8C5230]">
            Mỗi đơn hàng đã nhận được đánh giá 1 lần và cộng ngay <strong>+1 điểm tích lũy</strong>.
            Đủ <strong>5 điểm</strong> bạn có thể đổi Voucher trong trang Tài khoản!
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C3D35]">
              Mức độ hài lòng
            </label>
            <Rate value={reviewRating} onChange={(val) => setReviewRating(val || 5)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C3D35]">
              Bình luận của bạn <span className="text-[#E0485C]">*</span>
            </label>
            <Input.TextArea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Chia sẻ cảm nhận của bạn về hương vị bánh và dịch vụ giao hàng..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}