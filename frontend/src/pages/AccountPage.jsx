import { useEffect, useState, useCallback } from 'react';
import { Tabs, Tag, Spin, Empty, Progress, Button, Modal, Input, message } from 'antd';
import {
  UserOutlined,
  CrownOutlined,
  ShoppingOutlined,
  GiftOutlined,
  ClockCircleOutlined,
  StarOutlined,
} from '@ant-design/icons';
import { orderApi } from '../api/orderApi';

const TIER_STYLES = {
  GOLD: {
    bg: 'from-[#FFF4D1] via-[#FBE29D] to-[#E9B949]',
    text: 'text-[#6B4400]',
    badgeBg: '#D48806',
    desc: 'Hạng cao nhất tại LH Bakery (> 20 đơn hàng)',
  },
  SILVER: {
    bg: 'from-[#F6F8FA] via-[#E5E9F0] to-[#CBD2DC]',
    text: 'text-[#334155]',
    badgeBg: '#64748B',
    desc: 'Thành viên thân thiết (> 10 đơn hàng)',
  },
  BRONZE: {
    bg: 'from-[#FBECE0] via-[#ECC6A6] to-[#D49A6A]',
    text: 'text-[#5C3116]',
    badgeBg: '#B45309',
    desc: 'Thành viên gắn bó (> 5 đơn hàng)',
  },
  POTENTIAL: {
    bg: 'from-[#FFF1F3] via-[#FCE1E6] to-[#F6C4CE]',
    text: 'text-[#7A2334]',
    badgeBg: '#C84357',
    desc: 'Đã bắt đầu trải nghiệm bánh tại LH Bakery (từ 1 đơn)',
  },
  NEW: {
    bg: 'from-[#FCF7F1] via-[#F4E9DC] to-[#EAD7C4]',
    text: 'text-[#4A2C2A]',
    badgeBg: '#8C6B5E',
    desc: 'Chưa có đơn hàng nào — đặt chiếc bánh đầu tiên ngay nhé!',
  },
};

const ORDER_STATUS_MAP = {
  PENDING_PAYMENT: { label: 'Chờ duyệt chuyển khoản', color: 'orange' },
  PENDING: { label: 'Chờ xác nhận', color: 'gold' },
  WAITING_SHOP_CONFIRM: { label: 'Chờ chủ shop phản hồi', color: 'orange' },
  QUOTED: { label: 'Đã báo giá • Chờ bạn đồng ý', color: 'blue' },
  CONFIRMED: { label: 'Đã xác nhận', color: 'cyan' },
  PREPARING: { label: 'Đang chuẩn bị bánh', color: 'blue' },
  BAKING: { label: 'Đang làm bánh', color: 'purple' },
  SHIPPING: { label: 'Đang giao hàng', color: 'processing' },
  DELIVERED: { label: 'Đã giao hàng', color: 'lime' },
  COMPLETED: { label: 'Hoàn tất', color: 'green' },
  CANCELLED: { label: 'Đã hủy', color: 'red' },
};

const PAYMENT_LABEL = {
  BANK_TRANSFER: 'Chuyển khoản Techcombank',
  COD: 'Thanh toán khi nhận hàng (COD)',
  WAIT_CONFIRM: 'Chờ chủ shop báo giá',
};

const VOUCHER_SOURCE_LABEL = {
  LUCKY_WHEEL: 'Vòng quay may mắn',
  SCRATCH_CARD: 'Cào thẻ bánh kem',
  LUCKY_DRAW: 'Bốc thăm may mắn',
  COIN_SHAKE: 'Lắc xu may mắn',
  CAKE_PUZZLE: 'Ghép hình bánh kem',
  LOYALTY_REDEEM: 'Đổi điểm tích lũy',
  ADMIN_CAMPAIGN: 'Sự kiện & Lễ hội',
  ADMIN_GIFT: 'Quà tặng từ LH Bakery',
};

const formatVoucherReceivedAt = (dateVal) => {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ngày ${pad(d.getDate())}/${pad(
    d.getMonth() + 1
  )}/${d.getFullYear()}`;
};

export default function AccountPage({
  user,
  onGoProducts,
  onGoCustomCake,
  onAcceptCustomQuote,
  onDeclineCustomQuote,
}) {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [redeeming, setRedeeming] = useState(false);
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [claimingVoucher, setClaimingVoucher] = useState(false);

  const loadSummary = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await orderApi.getAccountSummary();
      setSummary(res.data);
    } catch (_) {
      message.error('Không thể tải thông tin tài khoản.');
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(true);
  }, [loadSummary]);

  const handleRedeemPoints = async () => {
    setRedeeming(true);
    try {
      const { data } = await orderApi.redeemPoints();
      Modal.success({
        centered: true,
        title: (
          <span className="font-serif text-lg font-bold text-[#4A2C2A]">
            Đổi điểm thành công!
          </span>
        ),
        content: (
          <div className="space-y-2 pt-2 text-sm text-[#5C3D35]">
            <p className="mb-0">
              Bạn vừa đổi <strong>5 điểm tích lũy</strong> và nhận được:
            </p>
            <div className="rounded-xl border border-dashed border-[#E5B897] bg-[#FFF8F0] p-3">
              <div className="font-serif text-base font-bold text-[#C53048]">
                {data.voucher?.title}
              </div>
              <div className="mt-1 text-xs">
                Mã Voucher: <strong className="font-mono text-[#4A2C2A]">{data.voucher?.code}</strong>
              </div>
              <div className="mt-0.5 text-xs text-[#7A5B50]">
                Thời gian nhận: {formatVoucherReceivedAt(data.voucher?.createdAt || new Date())}
              </div>
            </div>
            <p className="mb-0 text-xs text-[#7A5B50]">
              Voucher đã được lưu vào Kho Voucher và có thể chọn áp dụng ngay khi thanh toán.
            </p>
          </div>
        ),
        okText: 'Tuyệt vời!',
      });
      loadSummary(false);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể đổi điểm tích lũy.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleClaimVoucher = async ({ code, campaignId } = {}) => {
    const cleanCode = String(code ?? voucherCodeInput).trim();
    if (!cleanCode && !campaignId) {
      message.warning('Vui lòng nhập mã voucher để lưu.');
      return;
    }
    setClaimingVoucher(true);
    try {
      const { data } = await orderApi.claimVoucher({
        code: cleanCode || undefined,
        campaignId: campaignId || undefined,
      });
      message.success(data.message || 'Đã lưu voucher vào kho của bạn!');
      if (!campaignId) setVoucherCodeInput('');
      await loadSummary(false);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể nhận voucher lúc này.');
    } finally {
      setClaimingVoucher(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Spin size="large" />
        <p className="mt-3 font-serif text-base text-[#7A5B50]">
          Đang tải hồ sơ & lịch sử đặt bánh của bạn...
        </p>
      </div>
    );
  }

  const stats = summary?.stats || {
    totalOrders: 0,
    totalSpent: 0,
    loyaltyPoints: 0,
    tier: {
      key: 'NEW',
      label: 'Khách hàng mới',
      nextTierLabel: 'Khách hàng tiềm năng',
      ordersToNext: 1,
      targetOrders: 1,
    },
  };
  const orders = summary?.orders || [];
  const customOrders = summary?.customOrders || [];
  const vouchers = summary?.vouchers || [];
  const availableCampaigns = summary?.availableCampaigns || [];

  const loyaltyPoints = Number(stats.loyaltyPoints || 0);
  const pointsTowardNext = Math.min(5, loyaltyPoints);
  const canRedeem = loyaltyPoints >= 5;

  const tierKey = stats.tier?.key || 'NEW';
  const tierStyle = TIER_STYLES[tierKey] || TIER_STYLES.NEW;
  const progressPercent =
    tierKey === 'GOLD'
      ? 100
      : Math.min(100, Math.round((stats.totalOrders / Math.max(1, stats.tier.targetOrders)) * 100));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5">
      {/* THẺ HỒ SƠ & HẠNG THÀNH VIÊN */}
      <section
        className={`relative overflow-hidden rounded-[28px] border border-[#E7D4C3] bg-gradient-to-r p-6 shadow-sm sm:p-8 ${tierStyle.bg}`}
      >
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                className="h-18 w-18 rounded-full border-4 border-white object-cover shadow-sm"
              />
            ) : (
              <span className="flex h-18 w-18 items-center justify-center rounded-full border-4 border-white bg-[#FFFDF9] text-2xl text-[#8C5230] shadow-sm">
                <UserOutlined />
              </span>
            )}

            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold text-white shadow-2xs"
                style={{ backgroundColor: tierStyle.badgeBg }}
              >
                <CrownOutlined />
                {stats.tier.label}
              </span>
              <h1 className={`mt-1.5 font-serif text-2xl font-bold sm:text-3xl ${tierStyle.text}`}>
                {user?.fullName || 'Khách hàng LH Bakery'}
              </h1>
              <div className={`text-xs opacity-85 ${tierStyle.text}`}>
                {user?.email} • {tierStyle.desc}
              </div>
            </div>
          </div>

          {/* Tiến độ lên hạng */}
          <div className="w-full rounded-2xl bg-white/80 p-4 backdrop-blur-xs md:w-72">
            <div className="flex items-center justify-between text-xs font-semibold text-[#4A2C2A]">
              <span>Tiến độ hạng thành viên</span>
              <span>{stats.totalOrders} đơn</span>
            </div>
            <Progress
              percent={progressPercent}
              showInfo={false}
              strokeColor={tierStyle.badgeBg}
              trailColor="#EFE1D3"
              className="mt-1.5 mb-1"
            />
            <div className="text-[11px] text-[#7A5B50]">
              {stats.tier.nextTierLabel ? (
                <>
                  Cần thêm <strong>{stats.tier.ordersToNext} đơn</strong> để lên{' '}
                  <strong>{stats.tier.nextTierLabel}</strong>
                </>
              ) : (
                <strong>Bạn đã đạt hạng thành viên cao nhất!</strong>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Ô THỐNG KÊ NHANH */}
      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs">
          <div className="text-xs font-semibold text-[#8C6B5E] uppercase">Tổng số đơn đã đặt</div>
          <div className="mt-1.5 font-serif text-3xl font-bold text-[#4A2C2A]">
            {stats.totalOrders} <span className="text-sm font-normal text-[#8C6B5E]">đơn</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs">
          <div className="text-xs font-semibold text-[#8C6B5E] uppercase">
            Tổng số tiền bánh đã đặt
          </div>
          <div className="font-price mt-1 text-3xl font-bold italic text-[#C53048]">
            {Number(stats.totalSpent || 0).toLocaleString('vi-VN')} ₫
          </div>
        </div>

        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs">
          <div className="text-xs font-semibold text-[#8C6B5E] uppercase">Phân loại khách hàng</div>
          <div className="mt-1.5 flex items-center gap-2 font-serif text-xl font-bold text-[#4A2C2A]">
            <CrownOutlined style={{ color: tierStyle.badgeBg }} />
            {stats.tier.label}
          </div>
        </div>
      </section>

      {/* ĐIỂM TÍCH LŨY & ĐỔI VOUCHER */}
      <section className="mt-5 rounded-2xl border border-[#F0D9B5] bg-gradient-to-r from-[#FFFDF8] via-[#FFF6E8] to-[#FCEEE0] p-5 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D97706] text-xl text-white shadow-xs">
              <StarOutlined />
            </span>
            <div>
              <div className="text-xs font-bold tracking-wide text-[#B45309] uppercase">
                Điểm tích lũy đánh giá đơn hàng
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <span className="font-sans text-3xl font-extrabold tabular-nums text-[#4A2C2A]">
                  {loyaltyPoints}
                </span>
                <span className="text-sm font-medium text-[#7A5B50]">điểm hiện có</span>
                {canRedeem && (
                  <Tag color="green" style={{ borderRadius: 999, margin: 0 }}>
                    Đủ điều kiện đổi Voucher!
                  </Tag>
                )}
              </div>
              <p className="mt-1 mb-0 text-xs text-[#6E4D42]">
                Đánh giá mỗi đơn hàng đã nhận được <strong>+1 điểm</strong>. Đủ{' '}
                <strong>5 điểm</strong> đổi ngay Voucher ngẫu nhiên (10k, 20k, 50k hoặc Freeship).
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2 md:w-72">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5C3D35]">
              <span>Tiến độ đổi thưởng</span>
              <span>{pointsTowardNext}/5 điểm</span>
            </div>
            <Progress
              percent={Math.round((pointsTowardNext / 5) * 100)}
              showInfo={false}
              strokeColor="#D97706"
              trailColor="#F2DFC4"
              className="m-0"
            />
            <Button
              type="primary"
              icon={<GiftOutlined />}
              loading={redeeming}
              disabled={!canRedeem}
              onClick={handleRedeemPoints}
              className="mt-1 !h-10 !rounded-full !bg-[#D97706] !font-semibold disabled:!bg-[#E5D5C5]"
            >
              {canRedeem
                ? 'Đổi 5 điểm lấy Voucher ngay'
                : `Cần thêm ${5 - loyaltyPoints} điểm để đổi`}
            </Button>
          </div>
        </div>
      </section>

      {/* TABS: LỊCH SỬ ĐẶT HÀNG & KHO VOUCHER */}
      <section className="mt-6 rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs sm:p-6">
        <Tabs
          defaultActiveKey="orders"
          items={[
            {
              key: 'orders',
              label: (
                <span className="font-semibold">
                  <ShoppingOutlined className="mr-1.5" />
                  Lịch sử đặt hàng ({orders.length + customOrders.length})
                </span>
              ),
              children: (
                <div className="mt-3 space-y-6">
                  {orders.length === 0 && customOrders.length === 0 ? (
                    <div className="py-10 text-center">
                      <Empty description="Bạn chưa có đơn đặt bánh nào." />
                      <div className="mt-4 flex justify-center gap-3">
                        <Button type="primary" onClick={onGoProducts} className="!rounded-full">
                          Xem thực đơn bánh
                        </Button>
                        <Button onClick={onGoCustomCake} className="!rounded-full">
                          Thiết kế bánh riêng
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Danh sách đơn hàng từ Giỏ / Thanh toán */}
                      {orders.length > 0 && (
                        <div className="space-y-4">
                          {orders.map((ord) => {
                            const st = ORDER_STATUS_MAP[ord.status] || {
                              label: ord.status,
                              color: 'default',
                            };
                            return (
                              <div
                                key={ord.id}
                                className="rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1]/60 p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE1D3] pb-3">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="font-serif text-base font-bold text-[#4A2C2A]">
                                      Đơn #{ord.orderCode}
                                    </span>
                                    <Tag color={st.color} style={{ borderRadius: 999, margin: 0 }}>
                                      {st.label}
                                    </Tag>
                                    {ord.voucherCode && (
                                      <Tag color="magenta" style={{ borderRadius: 999, margin: 0 }}>
                                        Voucher {ord.voucherCode} (-
                                        {Number(ord.discountAmount || 0).toLocaleString('vi-VN')} ₫)
                                      </Tag>
                                    )}
                                  </div>
                                  <span className="text-xs text-[#8C6B5E]">
                                    <ClockCircleOutlined className="mr-1" />
                                    {new Date(ord.createdAt).toLocaleString('vi-VN')}
                                  </span>
                                </div>

                                <div className="mt-3 space-y-2">
                                  {ord.items?.map((item) => (
                                    <div key={item.id} className="flex items-center gap-3">
                                      {item.productImg && (
                                        <img
                                          src={item.productImg}
                                          alt={item.productName}
                                          referrerPolicy="no-referrer"
                                          className="h-12 w-12 rounded-xl object-cover"
                                        />
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="truncate text-sm font-semibold text-[#4A2C2A]">
                                          {item.productName}
                                        </div>
                                        <div className="text-xs text-[#8C6B5E]">
                                          Số lượng: {item.quantity}
                                          {item.isCustom && ' • Bánh thiết kế riêng'}
                                        </div>
                                      </div>
                                      <div className="font-price text-base font-bold italic text-[#C53048]">
                                        {item.isCustom
                                          ? 'Chờ báo giá'
                                          : `${(item.unitPrice * item.quantity).toLocaleString('vi-VN')} ₫`}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {ord.status === 'CANCELLED' && ord.cancelReason && (
                                  <div className="mt-3 rounded-xl bg-[#FFF5F5] px-3 py-2 text-xs text-[#A94442]">
                                    <strong>Lý do hủy:</strong> {ord.cancelReason}
                                  </div>
                                )}

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE1D3] pt-3 text-xs text-[#6E4D42]">
                                  <div>
                                    <span>{PAYMENT_LABEL[ord.paymentMethod] || ord.paymentMethod}</span>
                                    <span className="mx-2">•</span>
                                    <span>Giao đến: {ord.deliveryAddress}</span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-sm">
                                    {ord.status === 'QUOTED' && (
                                      <>
                                        <Button
                                          size="small"
                                          type="primary"
                                          className="!rounded-full !font-semibold"
                                          onClick={() =>
                                            onAcceptCustomQuote?.({
                                              orderId: ord.id,
                                              title: `Đơn bánh thiết kế #${ord.orderCode}`,
                                              price: Number(ord.subtotal || ord.totalPayNow || 0),
                                              discountAmount: Number(ord.discountAmount || 0),
                                              recipientName: ord.recipientName || user?.fullName || '',
                                              recipientPhone: ord.recipientPhone || user?.phone || '',
                                              deliveryAddress: ord.deliveryAddress || '',
                                            })
                                          }
                                        >
                                          Đồng Ý &amp; Thanh Toán
                                        </Button>
                                        <Button
                                          size="small"
                                          danger
                                          className="!rounded-full"
                                          onClick={() => onDeclineCustomQuote?.(ord.id)}
                                        >
                                          Từ chối
                                        </Button>
                                      </>
                                    )}
                                    <span>
                                      Tổng thanh toán:{' '}
                                      <strong className="font-price text-lg italic text-[#C53048]">
                                        {Number(ord.totalPayNow || 0).toLocaleString('vi-VN')} ₫
                                      </strong>
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Danh sách đơn bánh thiết kế đặt trực tiếp */}
                      {customOrders.length > 0 && (
                        <div>
                          <h3 className="mb-3 font-serif text-lg font-bold text-[#4A2C2A]">
                            Yêu Cầu Thiết Kế Bánh Riêng ({customOrders.length})
                          </h3>
                          <div className="space-y-3">
                            {customOrders.map((c) => {
                              const st = ORDER_STATUS_MAP[c.status] || {
                                label: c.status,
                                color: 'orange',
                              };
                              return (
                                <div
                                  key={c.id}
                                  className="flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-[#E4C9B1] bg-[#FFFDF9] p-4 sm:flex-row sm:items-center"
                                >
                                  <div className="flex items-center gap-3">
                                    {c.referenceImage && (
                                      <img
                                        src={c.referenceImage}
                                        alt={c.cakeType}
                                        className="h-14 w-14 rounded-xl object-cover"
                                      />
                                    )}
                                    <div className="text-xs text-[#6E4D42]">
                                      <div className="flex items-center gap-2">
                                        <strong className="font-serif text-sm text-[#4A2C2A]">
                                          {c.cakeType} ({c.size})
                                        </strong>
                                        <Tag color={st.color} style={{ borderRadius: 999, margin: 0 }}>
                                          {st.label}
                                        </Tag>
                                      </div>
                                      <div className="mt-0.5">
                                        Màu: {c.color} • Chữ: {c.inscription || 'Không ghi'}
                                      </div>
                                      <div className="text-[11px] text-[#9A7A6D]">
                                        {new Date(c.createdAt).toLocaleString('vi-VN')}
                                      </div>
                                      {c.adminNote && (
                                        <div className="mt-1 text-[11px] text-[#B26943]">
                                          Phản hồi shop: <strong>{c.adminNote}</strong>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex flex-col items-end gap-2 text-right">
                                    <div>
                                      <div className="text-[11px] text-[#8C6B5E]">
                                        {c.finalPrice ? 'Giá shop đã báo' : 'Giá mong muốn'}
                                      </div>
                                      <div className="font-price text-xl font-bold italic text-[#C53048]">
                                        {Number(c.finalPrice || c.desiredPrice || 0).toLocaleString('vi-VN')} ₫
                                      </div>
                                    </div>
                                    {c.status === 'QUOTED' && (
                                      <div className="flex flex-wrap justify-end gap-2">
                                        <Button
                                          type="primary"
                                          size="small"
                                          onClick={() =>
                                            onAcceptCustomQuote?.({
                                              orderId: c.id,
                                              title: `${c.cakeType} (${c.size})`,
                                              price: c.finalPrice || c.desiredPrice || 300000,
                                              recipientName: c.recipientName,
                                              recipientPhone: c.recipientPhone,
                                              deliveryAddress: c.deliveryAddress,
                                            })
                                          }
                                          className="!rounded-full !font-semibold"
                                        >
                                          Đồng Ý &amp; Thanh Toán
                                        </Button>
                                        <Button
                                          danger
                                          size="small"
                                          onClick={() => onDeclineCustomQuote?.(c.id)}
                                          className="!rounded-full"
                                        >
                                          Từ chối
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ),
            },
            {
              key: 'vouchers',
              label: (
                <span className="font-semibold">
                  <GiftOutlined className="mr-1.5" />
                  Kho Voucher của tôi ({vouchers.length})
                </span>
              ),
              children: (
                <div className="mt-3 space-y-5">
                  {/* Nhập mã voucher khuyến mãi / lễ hội */}
                  <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EFE1D3] bg-[#FFFBF6] p-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="font-serif text-sm font-bold text-[#4A2C2A]">
                        Nhập mã Voucher / Khuyến mãi từ LH Bakery
                      </div>
                      <div className="text-xs text-[#7A5B50]">
                        Lưu mã ưu đãi lễ hội hoặc mã riêng vào kho để dùng khi thanh toán.
                      </div>
                    </div>
                    <div className="flex w-full gap-2 sm:w-auto sm:min-w-[300px]">
                      <Input
                        value={voucherCodeInput}
                        onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                        onPressEnter={() => handleClaimVoucher()}
                        placeholder="VD: NOEL50K, TET2027..."
                        className="!rounded-full font-mono text-xs"
                      />
                      <Button
                        type="primary"
                        loading={claimingVoucher}
                        onClick={() => handleClaimVoucher()}
                        className="!rounded-full !font-semibold"
                      >
                        Lưu mã
                      </Button>
                    </div>
                  </div>

                  {/* Danh sách chiến dịch voucher đang mở từ cửa hàng */}
                  {availableCampaigns.length > 0 && (
                    <div className="rounded-2xl border border-[#F2D5B8] bg-gradient-to-r from-[#FFF9F2] to-[#FCEEE5] p-4">
                      <div className="mb-3 flex items-center gap-2 font-serif text-base font-bold text-[#4A2C2A]">
                        <GiftOutlined className="text-[#C84357]" />
                        <span>Voucher Khuyến Mãi &amp; Lễ Hội Từ Tiệm</span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {availableCampaigns.map((camp) => {
                          const remaining =
                            Number(camp.usageLimit) > 0
                              ? Math.max(0, Number(camp.usageLimit) - Number(camp.claimedCount || 0))
                              : null;
                          return (
                            <div
                              key={camp.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-[#E9D1B9] bg-white p-3.5"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-md bg-[#FFF1F3] px-2 py-0.5 font-mono text-xs font-extrabold text-[#C53048]">
                                    {camp.code}
                                  </span>
                                  {remaining !== null && (
                                    <span className="text-[11px] font-medium text-[#8C6B5E]">
                                      • Còn {remaining} lượt
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 truncate font-serif text-sm font-bold text-[#4A2C2A]">
                                  {camp.title}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#7A5B50]">
                                  HSD: {new Date(camp.expiresAt).toLocaleDateString('vi-VN')}
                                  {Number(camp.minOrderValue || 0) > 0 && (
                                    <span>
                                      {' '}• Đơn từ {Number(camp.minOrderValue).toLocaleString('vi-VN')} ₫
                                    </span>
                                  )}
                                </div>
                                {camp.userClaimed && formatVoucherReceivedAt(camp.userClaimedAt) && (
                                  <div className="mt-0.5 text-[11px] text-[#6E4D42]">
                                    Đã nhận: {formatVoucherReceivedAt(camp.userClaimedAt)}
                                  </div>
                                )}
                              </div>
                              {camp.userClaimed ? (
                                <Tag color="green" style={{ borderRadius: 999, margin: 0 }}>
                                  {camp.userVoucherUsed ? 'Đã dùng' : 'Đã lưu'}
                                </Tag>
                              ) : (
                                <Button
                                  type="primary"
                                  size="small"
                                  loading={claimingVoucher}
                                  onClick={() => handleClaimVoucher({ campaignId: camp.id })}
                                  className="shrink-0 !rounded-full !font-semibold"
                                >
                                  Lưu ngay
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {vouchers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E4C9B1] bg-[#FCF7F1]/70 px-6 py-14 text-center">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-2xl text-[#C87D55] shadow-xs">
                        <GiftOutlined />
                      </span>
                      <h3 className="mt-3 font-serif text-xl font-bold text-[#4A2C2A]">
                        Bạn chưa có Voucher nào
                      </h3>
                      <p className="mt-1 max-w-md text-xs text-[#7A5B50]">
                        Đánh giá đơn hàng đã nhận để tích đủ 5 điểm đổi Voucher hoặc ghé Minigame để
                        nhận thêm ưu đãi nhé!
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {vouchers.map((v) => {
                        const isExpired = new Date(v.expiresAt) <= new Date();
                        const isPercent = v.discountType === 'PERCENT';
                        const isFreeship = v.discountType === 'FREESHIP';
                        return (
                          <div
                            key={v.id}
                            className={`flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed p-4 ${
                              v.isUsed || isExpired
                                ? 'border-[#E5DDD8] bg-[#FAF7F5] opacity-65'
                                : 'border-[#E5B897] bg-gradient-to-r from-[#FFFDF9] to-[#FCEEE5]'
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <Tag
                                  color={isFreeship ? 'green' : isPercent ? 'orange' : 'volcano'}
                                  style={{ borderRadius: 999, margin: 0, fontWeight: 700 }}
                                >
                                  {isFreeship
                                    ? 'FREESHIP'
                                    : isPercent
                                      ? `GIẢM ${v.discountValue}%`
                                      : 'GIẢM GIÁ'}
                                </Tag>
                                <span className="font-mono text-xs font-bold text-[#C53048]">
                                  {v.code}
                                </span>
                              </div>
                              <div className="mt-1.5 font-serif text-base font-bold text-[#4A2C2A]">
                                {v.title}
                              </div>
                              {formatVoucherReceivedAt(v.createdAt) && (
                                <div className="mt-1 flex items-center gap-1.5 text-xs text-[#6E4D42]">
                                  <ClockCircleOutlined className="text-[#C87D55]" />
                                  <span>Thời gian nhận: {formatVoucherReceivedAt(v.createdAt)}</span>
                                </div>
                              )}
                              <div className="mt-0.5 text-[11px] text-[#8C6B5E]">
                                Hạn dùng: {new Date(v.expiresAt).toLocaleDateString('vi-VN')} • Nguồn:{' '}
                                {VOUCHER_SOURCE_LABEL[v.source] || 'Ưu đãi LH Bakery'}
                              </div>
                              {(Number(v.minOrderValue || 0) > 0 ||
                                (isPercent && Number(v.maxDiscount || 0) > 0)) && (
                                <div className="mt-0.5 text-[11px] font-medium text-[#B45309]">
                                  {Number(v.minOrderValue || 0) > 0 &&
                                    `Đơn tối thiểu ${Number(v.minOrderValue).toLocaleString('vi-VN')} ₫`}
                                  {Number(v.minOrderValue || 0) > 0 &&
                                    isPercent &&
                                    Number(v.maxDiscount || 0) > 0 &&
                                    ' • '}
                                  {isPercent &&
                                    Number(v.maxDiscount || 0) > 0 &&
                                    `Giảm tối đa ${Number(v.maxDiscount).toLocaleString('vi-VN')} ₫`}
                                </div>
                              )}
                            </div>

                            <Tag
                              color={v.isUsed ? 'default' : isExpired ? 'red' : 'gold'}
                              style={{ borderRadius: 999 }}
                            >
                              {v.isUsed ? 'Đã dùng' : isExpired ? 'Hết hạn' : 'Chưa dùng'}
                            </Tag>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}