import { useState, useMemo, useEffect } from 'react';
import {
  Alert,
  Button,
  Form,
  Input,
  Radio,
  Result,
  Select,
  Tag,
  message,
} from 'antd';
import {
  ArrowLeftOutlined,
  BankOutlined,
  CopyOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  GiftOutlined,
} from '@ant-design/icons';
import { orderApi } from '../api/orderApi';

const { TextArea } = Input;

const DELIVERY_AREAS = [
  { value: 'THU_DAU_MOT', label: 'TP. Thủ Dầu Một (Miễn phí vận chuyển)', fee: 0, supported: true },
  { value: 'THUAN_AN', label: 'TP. Thuận An (Miễn phí vận chuyển)', fee: 0, supported: true },
  { value: 'TAN_UYEN', label: 'TP. Tân Uyên (Miễn phí vận chuyển)', fee: 0, supported: true },
  { value: 'CU_CHI', label: 'Huyện Củ Chi (Miễn phí vận chuyển)', fee: 0, supported: true },
  { value: 'TPHCM', label: 'TP. Hồ Chí Minh — Các quận/huyện khác (+30.000 ₫)', fee: 30000, supported: true },
  { value: 'OTHER_FAR', label: 'Khu vực xa hơn / Tỉnh thành khác', fee: null, supported: false },
];

const COD_FEE = 15000;
const BANK_INFO = {
  bankCode: 'TCB',
  bankName: 'Techcombank',
  accountNumber: '7722227722',
  accountName: 'HUYNH DUY LUAN',
};

export default function CheckoutPage({
  user,
  cart,
  onBack,
  onOrderSuccess,
  onGoHome,
}) {
  const [form] = Form.useForm();
  const [deliveryArea, setDeliveryArea] = useState('THU_DAU_MOT');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState(null);

  // Voucher tích lũy & khuyến mãi của khách hàng
  const [vouchers, setVouchers] = useState([]);
  const [availableCampaigns, setAvailableCampaigns] = useState([]);
  const [selectedVoucherId, setSelectedVoucherId] = useState(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [claimingCode, setClaimingCode] = useState(false);

  useEffect(() => {
    let mounted = true;
    orderApi
      .getAccountSummary()
      .then(({ data }) => {
        if (!mounted) return;
        const now = new Date();
        const available = (data?.vouchers || []).filter(
          (v) => !v.isUsed && new Date(v.expiresAt) > now
        );
        setVouchers(available);
        setAvailableCampaigns(data?.availableCampaigns || []);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleApplyPromoCode = async ({ code, campaignId } = {}) => {
    const cleanCode = String(code ?? promoCodeInput).trim();
    if (!cleanCode && !campaignId) {
      message.warning('Vui lòng nhập mã voucher để áp dụng.');
      return;
    }
    setClaimingCode(true);
    try {
      const { data } = await orderApi.claimVoucher({
        code: cleanCode || undefined,
        campaignId: campaignId || undefined,
      });
      const v = data.voucher;
      if (v) {
        setVouchers((prev) => (prev.some((x) => x.id === v.id) ? prev : [v, ...prev]));
        setSelectedVoucherId(v.id);
        if (campaignId) {
          setAvailableCampaigns((prev) =>
            prev.map((c) =>
              c.id === campaignId
                ? { ...c, userClaimed: true, userVoucherId: v.id, userVoucherCode: v.code }
                : c
            )
          );
        }
      }
      if (!campaignId) setPromoCodeInput('');
      message.success(data.message || 'Đã áp dụng voucher!');
    } catch (err) {
      message.error(err.response?.data?.message || 'Mã voucher không hợp lệ hoặc đã hết lượt.');
    } finally {
      setClaimingCode(false);
    }
  };

  const standardItems = useMemo(() => cart.filter((i) => !i.isCustom), [cart]);
  const customItems = useMemo(() => cart.filter((i) => i.isCustom), [cart]);

  const hasStandard = standardItems.length > 0;
  const hasCustom = customItems.length > 0;

  const selectedAreaObj =
    DELIVERY_AREAS.find((a) => a.value === deliveryArea) || DELIVERY_AREAS[0];
  const isUnsupportedArea = !selectedAreaObj.supported;

  const subtotal = standardItems.reduce(
    (sum, item) => sum + (item.priceNumber || 0) * (item.quantity || 1),
    0
  );
  const shippingFee = hasStandard && selectedAreaObj.supported ? selectedAreaObj.fee : 0;
  const codFee = hasStandard && paymentMethod === 'COD' ? COD_FEE : 0;

  const selectedVoucher = useMemo(
    () => vouchers.find((v) => v.id === selectedVoucherId) || null,
    [vouchers, selectedVoucherId]
  );

  const discountAmount = useMemo(() => {
    if (!hasStandard || !selectedVoucher) return 0;
    const minOrder = Number(selectedVoucher.minOrderValue || 0);
    if (minOrder > 0 && subtotal < minOrder) return 0;
    if (selectedVoucher.discountType === 'FREESHIP') {
      if (shippingFee <= 0) return 0;
      const val = Number(selectedVoucher.discountValue || 0);
      return val > 0 ? Math.min(shippingFee, val) : shippingFee;
    }
    if (selectedVoucher.discountType === 'PERCENT') {
      const pct = Math.min(100, Math.max(0, Number(selectedVoucher.discountValue || 0)));
      let raw = Math.round((subtotal * pct) / 100);
      const maxCap = Number(selectedVoucher.maxDiscount || 0);
      if (maxCap > 0) raw = Math.min(raw, maxCap);
      return Math.min(subtotal, raw);
    }
    return Math.min(subtotal, Number(selectedVoucher.discountValue || 0));
  }, [hasStandard, selectedVoucher, shippingFee, subtotal]);

  const totalPayNow = hasStandard
    ? Math.max(0, subtotal + shippingFee + codFee - discountAmount)
    : 0;

  const transferNote = `LH BAKERY ${(user?.fullName || 'KHACH').toUpperCase()}`;
  const vietQrUrl = `https://img.vietqr.io/image/${BANK_INFO.bankCode}-${BANK_INFO.accountNumber}-compact2.png?amount=${totalPayNow}&addInfo=${encodeURIComponent(
    transferNote
  )}&accountName=${encodeURIComponent(BANK_INFO.accountName)}`;

  const handleCopyAccount = () => {
    navigator.clipboard?.writeText(BANK_INFO.accountNumber);
    message.success('Đã sao chép số tài khoản 7722227722!');
  };

  const handleFinish = async (values) => {
    if (isUnsupportedArea) {
      message.error('Rất tiếc, LH Bakery không nhận giao bánh ở khu vực quá xa.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await orderApi.createOrder({
        recipientName: values.recipientName,
        recipientPhone: values.recipientPhone,
        deliveryArea,
        deliveryAddress: values.deliveryAddress,
        deliveryNote: values.deliveryNote,
        paymentMethod: hasStandard ? paymentMethod : 'WAIT_CONFIRM',
        voucherId: hasStandard ? selectedVoucherId || null : null,
        items: cart,
      });

      setCreatedOrder(data.order);
      onOrderSuccess?.(data.order, data.notification);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể hoàn tất đơn hàng.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    const confirmedQrUrl =
      createdOrder.paymentMethod === 'BANK_TRANSFER' && createdOrder.totalPayNow > 0
        ? `https://img.vietqr.io/image/${BANK_INFO.bankCode}-${BANK_INFO.accountNumber}-compact2.png?amount=${createdOrder.totalPayNow}&addInfo=${encodeURIComponent(
            `LH BAKERY ${createdOrder.orderCode}`
          )}&accountName=${encodeURIComponent(BANK_INFO.accountName)}`
        : null;

    return (
      <div className="mx-auto max-w-3xl px-5 py-12">
        <div className="rounded-3xl border border-[#EAD8C7] bg-white p-8 shadow-sm">
          <Result
            status="success"
            title={
              <span className="font-serif text-2xl font-bold text-[#4A2C2A]">
                {createdOrder.hasCustomItems && createdOrder.totalPayNow === 0
                  ? `Đã gửi yêu cầu bánh custom #${createdOrder.orderCode}`
                  : `Đặt hàng thành công #${createdOrder.orderCode}`}
              </span>
            }
            subTitle={
              <div className="space-y-2 text-sm text-[#7A5B50]">
                <p>
                  Người nhận: <strong>{createdOrder.recipientName}</strong> —{' '}
                  <strong>{createdOrder.recipientPhone}</strong>
                </p>
                <p>Địa chỉ: {createdOrder.deliveryAddress}</p>
                {createdOrder.voucherCode && (
                  <p className="font-medium text-[#2F7A4D]">
                    Đã áp dụng voucher <strong>{createdOrder.voucherCode}</strong> (-
                    {Number(createdOrder.discountAmount || 0).toLocaleString('vi-VN')} ₫)
                  </p>
                )}
                {createdOrder.totalPayNow > 0 && (
                  <p>
                    Số tiền thanh toán chính xác:{' '}
                    <strong className="font-price text-lg italic text-[#C53048]">
                      {createdOrder.totalPayNow.toLocaleString('vi-VN')} ₫
                    </strong>{' '}
                    (
                    {createdOrder.paymentMethod === 'BANK_TRANSFER'
                      ? 'Chuyển khoản Techcombank'
                      : 'COD'}
                    )
                  </p>
                )}
                {confirmedQrUrl && (
                  <div className="mx-auto mt-3 flex max-w-md flex-col items-center gap-2 rounded-2xl border border-[#EFE1D3] bg-[#FFFDF9] p-4">
                    <img
                      src={confirmedQrUrl}
                      alt="VietQR đơn hàng"
                      className="h-44 w-44 rounded-xl border border-[#EFE1D3] object-contain"
                    />
                    <div className="text-xs text-[#5C3D35]">
                      Nội dung CK:{' '}
                      <strong className="font-mono text-[#4A2C2A]">
                        LH BAKERY {createdOrder.orderCode}
                      </strong>
                    </div>
                  </div>
                )}
                {createdOrder.hasCustomItems && (
                  <p className="font-medium text-[#C87D55]">
                    Riêng bánh thiết kế (custom) đang chờ chủ shop LH Bakery phản hồi — hệ thống sẽ
                    gửi thông báo popup ngay khi shop xác nhận.
                  </p>
                )}
              </div>
            }
            extra={[
              <Button
                key="home"
                type="primary"
                size="large"
                onClick={onGoHome}
                className="!rounded-full !px-7 !font-semibold"
              >
                Về Trang chủ LH Bakery
              </Button>,
            ]}
          />
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16 text-center">
        <div className="rounded-3xl border border-[#EAD8C7] bg-white p-10">
          <h2 className="font-serif text-2xl font-bold text-[#4A2C2A]">Giỏ Bánh Đang Trống</h2>
          <p className="mt-2 text-sm text-[#8C6B5E]">
            Hãy chọn chiếc bánh bạn yêu thích hoặc thiết kế bánh riêng trước khi thanh toán.
          </p>
          <Button type="primary" size="large" onClick={onGoHome} className="mt-5 !rounded-full">
            Khám phá bánh ngay
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-5">
      <div className="mb-5 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex cursor-pointer items-center gap-2 rounded-full border border-[#DFC7B2] bg-white px-4 py-2 text-xs font-semibold text-[#5C3D35] transition hover:border-[#C87D55] hover:text-[#C87D55]"
        >
          <ArrowLeftOutlined />
          Quay lại
        </button>

        <h1 className="font-serif text-2xl font-bold text-[#4A2C2A]">Thanh Toán Đơn Bánh</h1>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        initialValues={{
          recipientName: user?.fullName || '',
          recipientPhone: user?.phone || '',
          deliveryAddress: '',
          deliveryNote: '',
        }}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* CỘT TRÁI */}
          <div className="space-y-6 lg:col-span-7">
            {/* 1. Thông tin giao hàng */}
            <div className="rounded-2xl border border-[#EFE1D3] bg-white p-6 shadow-2xs">
              <h2 className="mb-4 font-serif text-xl font-bold text-[#4A2C2A]">
                1. Thông Tin Người Nhận &amp; Địa Chỉ Giao Bánh
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Form.Item
                  name="recipientName"
                  label="Họ tên người nhận"
                  rules={[{ required: true, message: 'Vui lòng nhập tên người nhận' }]}
                  className="!mb-2"
                >
                  <Input size="large" placeholder="Nguyễn Văn A" />
                </Form.Item>

                <Form.Item
                  name="recipientPhone"
                  label="Số điện thoại"
                  rules={[
                    { required: true, message: 'Vui lòng nhập số điện thoại' },
                    { pattern: /^[0-9+\s]{9,13}$/, message: 'Số điện thoại chưa hợp lệ' },
                  ]}
                  className="!mb-2"
                >
                  <Input size="large" placeholder="09xx xxx xxx" />
                </Form.Item>
              </div>

              <div className="mt-2 mb-4">
                <label className="mb-1.5 block text-sm font-medium text-[#4A2C2A]">
                  Khu vực giao hàng <span className="text-[#E0485C]">*</span>
                </label>
                <Select
                  size="large"
                  value={deliveryArea}
                  onChange={setDeliveryArea}
                  className="w-full"
                  options={DELIVERY_AREAS.map((a) => ({ value: a.value, label: a.label }))}
                />

                {isUnsupportedArea ? (
                  <Alert
                    type="error"
                    showIcon
                    icon={<ExclamationCircleOutlined />}
                    className="mt-3 !rounded-xl"
                    message="Không hỗ trợ giao hàng khu vực này"
                    description="Các khu vực xa hơn Thủ Dầu Một, Thuận An, Tân Uyên, Củ Chi và TP.HCM hiện không nhận đơn vì bánh kem có thể bị chảy hoặc hư hại trong quá trình vận chuyển quá xa."
                  />
                ) : (
                  <div className="mt-2 text-xs font-medium text-[#2F7A4D]">
                    <CheckCircleOutlined className="mr-1" />
                    {selectedAreaObj.fee === 0
                      ? 'Khu vực này được miễn phí vận chuyển (0 ₫).'
                      : 'Phí vận chuyển lạnh khu vực TP.HCM là 30.000 ₫.'}
                  </div>
                )}
              </div>

              <Form.Item
                name="deliveryAddress"
                label="Địa chỉ chính xác (Số nhà, tên đường, phường/xã)"
                rules={[{ required: true, message: 'Vui lòng nhập địa chỉ giao bánh chính xác' }]}
                className="!mb-3"
              >
                <TextArea
                  rows={2}
                  placeholder="Ví dụ: 123 Đại lộ Bình Dương, P. Phú Hòa, TP. Thủ Dầu Một..."
                />
              </Form.Item>

              <Form.Item
                name="deliveryNote"
                label="Ghi chú giao hàng / Giờ nhận (tùy chọn)"
                className="!mb-0"
              >
                <Input size="large" placeholder="Ví dụ: Giao lúc 18h00, gọi trước khi đến..." />
              </Form.Item>
            </div>

            {/* 2. Phương thức thanh toán */}
            {hasStandard && (
              <div className="rounded-2xl border border-[#EFE1D3] bg-white p-6 shadow-2xs">
                <h2 className="mb-4 font-serif text-xl font-bold text-[#4A2C2A]">
                  2. Phương Thức Thanh Toán (Cho Bánh Có Giá)
                </h2>

                <Radio.Group
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="flex w-full flex-col gap-3"
                >
                  <div
                    onClick={() => setPaymentMethod('BANK_TRANSFER')}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      paymentMethod === 'BANK_TRANSFER'
                        ? 'border-[#C87D55] bg-[#FFF8F2]'
                        : 'border-[#EFE1D3] bg-white hover:border-[#DFC3AB]'
                    }`}
                  >
                    <Radio value="BANK_TRANSFER">
                      <span className="font-semibold text-[#4A2C2A]">
                        <BankOutlined className="mr-1.5 text-[#C84357]" />
                        Chuyển khoản ngân hàng Techcombank (Miễn phí COD)
                      </span>
                    </Radio>

                    {paymentMethod === 'BANK_TRANSFER' && (
                      <div className="mt-4 flex flex-col items-center gap-4 rounded-xl border border-[#F0DFCE] bg-white p-4 sm:flex-row">
                        <img
                          src={vietQrUrl}
                          alt="VietQR Techcombank"
                          className="h-40 w-40 shrink-0 rounded-xl border border-[#EFE1D3] object-contain"
                        />
                        <div className="space-y-1.5 text-xs text-[#5C3D35]">
                          <div className="text-sm font-bold text-[#4A2C2A]">
                            Ngân hàng: {BANK_INFO.bankName}
                          </div>
                          <div className="flex items-center gap-2">
                            <span>
                              Số tài khoản:{' '}
                              <strong className="text-sm text-[#C53048]">
                                {BANK_INFO.accountNumber}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyAccount();
                              }}
                              className="cursor-pointer rounded-md bg-[#FCF2E8] px-2 py-0.5 text-[11px] font-semibold text-[#C87D55] hover:bg-[#C87D55] hover:text-white"
                            >
                              <CopyOutlined className="mr-1" />
                              Copy
                            </button>
                          </div>
                          <div>
                            Chủ tài khoản: <strong>{BANK_INFO.accountName}</strong>
                          </div>
                          <div>
                            Số tiền:{' '}
                            <strong className="font-price text-base italic text-[#C53048]">
                              {totalPayNow.toLocaleString('vi-VN')} ₫
                            </strong>
                          </div>
                          <div>
                            Nội dung CK: <strong>{transferNote}</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div
                    onClick={() => setPaymentMethod('COD')}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      paymentMethod === 'COD'
                        ? 'border-[#C87D55] bg-[#FFF8F2]'
                        : 'border-[#EFE1D3] bg-white hover:border-[#DFC3AB]'
                    }`}
                  >
                    <Radio value="COD">
                      <span className="font-semibold text-[#4A2C2A]">
                        Thanh toán khi nhận hàng — COD (+15.000 ₫ phí thu hộ)
                      </span>
                    </Radio>
                    <p className="mt-1 mb-0 pl-6 text-xs text-[#8C6B5E]">
                      Thanh toán tiền mặt trực tiếp cho nhân viên giao bánh khi nhận hàng.
                    </p>
                  </div>
                </Radio.Group>
              </div>
            )}

            {hasCustom && (
              <Alert
                type="info"
                showIcon
                icon={<ClockCircleOutlined />}
                className="!rounded-2xl !border-[#E4CEBA] !bg-[#FFF9F2]"
                message={
                  <span className="font-bold text-[#4A2C2A]">
                    Bánh thiết kế (Custom) sẽ chờ chủ shop phản hồi
                  </span>
                }
                description="Các mẫu bánh thiết kế riêng trong giỏ hàng chưa thu tiền ngay. Sau khi bạn bấm gửi đơn, chủ shop LH Bakery sẽ xem mẫu, báo giá chốt và gửi thông báo popup trực tiếp tới tài khoản của bạn."
              />
            )}
          </div>

          {/* CỘT PHẢI: TÓM TẮT ĐƠN HÀNG + CHỌN VOUCHER */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-[#EFE1D3] bg-white p-6 shadow-2xs">
              <h2 className="font-serif text-xl font-bold text-[#4A2C2A]">
                Tóm Tắt Đơn Bánh ({cart.reduce((s, i) => s + i.quantity, 0)} Bánh)
              </h2>

              {hasStandard && (
                <div className="mt-4">
                  <div className="mb-2 text-xs font-bold tracking-wide text-[#8C6B5E] uppercase">
                    Bánh thanh toán ngay
                  </div>
                  <div className="space-y-2.5">
                    {standardItems.map((item, idx) => (
                      <div
                        key={`std-${idx}`}
                        className="flex items-center gap-3 rounded-xl bg-[#FCF7F1] p-2.5"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-[#4A2C2A]">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#8C6B5E]">SL: {item.quantity}</div>
                        </div>
                        <div className="font-price text-base font-bold italic text-[#C53048]">
                          {((item.priceNumber || 0) * item.quantity).toLocaleString('vi-VN')} ₫
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasCustom && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wide text-[#C87D55] uppercase">
                      Bánh thiết kế (Custom)
                    </span>
                    <Tag color="orange" style={{ borderRadius: 999, margin: 0 }}>
                      Chờ chủ shop phản hồi
                    </Tag>
                  </div>
                  <div className="space-y-2.5">
                    {customItems.map((item, idx) => (
                      <div
                        key={`cus-${idx}`}
                        className="flex items-start gap-3 rounded-xl border border-dashed border-[#E4C9B1] bg-[#FFFDF9] p-2.5"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-12 w-12 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-[#4A2C2A]">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#8C6B5E]">
                            Giá dự kiến: {item.priceText} (Chưa tính vào tổng thanh toán ngay)
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Chọn & Nhập Voucher tích lũy / khuyến mãi */}
              {hasStandard && (
                <div className="mt-4 rounded-xl border border-[#F0DFCE] bg-[#FFFBF6] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#4A2C2A]">
                      <GiftOutlined className="text-[#D97706]" />
                      Áp dụng Voucher ({vouchers.length} khả dụng)
                    </span>
                    {selectedVoucherId && (
                      <button
                        type="button"
                        onClick={() => setSelectedVoucherId(null)}
                        className="cursor-pointer text-[11px] font-semibold text-[#C84357] hover:underline"
                      >
                        Bỏ chọn
                      </button>
                    )}
                  </div>

                  {/* Nhập mã voucher khuyến mãi / lễ hội */}
                  <div className="mb-2.5 flex gap-2">
                    <Input
                      size="small"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      onPressEnter={(e) => {
                        e.preventDefault();
                        handleApplyPromoCode();
                      }}
                      placeholder="Nhập mã giảm giá hoặc mã lễ hội..."
                      className="!rounded-lg font-mono text-xs"
                    />
                    <Button
                      size="small"
                      type="primary"
                      loading={claimingCode}
                      onClick={() => handleApplyPromoCode()}
                      className="!rounded-lg !font-semibold"
                    >
                      Áp dụng
                    </Button>
                  </div>

                  {vouchers.length === 0 ? (
                    <div className="text-xs text-[#8C6B5E]">
                      Bạn chưa có voucher khả dụng. Nhập mã khuyến mãi hoặc chơi Minigame để nhận nhé!
                    </div>
                  ) : (
                    <>
                      <Select
                        allowClear
                        size="middle"
                        placeholder="Chọn voucher để giảm giá..."
                        value={selectedVoucherId}
                        onChange={(val) => setSelectedVoucherId(val || null)}
                        className="w-full"
                        options={vouchers.map((v) => {
                          const minOrd = Number(v.minOrderValue || 0);
                          const notEnough = minOrd > 0 && subtotal < minOrd;
                          const freeShipBlocked = v.discountType === 'FREESHIP' && shippingFee <= 0;
                          const minSuffix =
                            minOrd > 0 ? ` • Đơn từ ${minOrd.toLocaleString('vi-VN')} ₫` : '';
                          return {
                            value: v.id,
                            disabled: notEnough || freeShipBlocked,
                            label: `${v.code} — ${v.title}${minSuffix}${
                              notEnough
                                ? ' (Chưa đủ điều kiện)'
                                : freeShipBlocked
                                  ? ' (Đơn đã miễn phí ship)'
                                  : ''
                            } (HSD: ${new Date(v.expiresAt).toLocaleDateString('vi-VN')})`,
                          };
                        })}
                      />
                      {selectedVoucher &&
                        Number(selectedVoucher.minOrderValue || 0) > 0 &&
                        subtotal < Number(selectedVoucher.minOrderValue) && (
                          <div className="mt-1.5 text-[11px] font-medium text-[#C53048]">
                            Voucher này yêu cầu đơn tiền bánh tối thiểu{' '}
                            {Number(selectedVoucher.minOrderValue).toLocaleString('vi-VN')} ₫.
                          </div>
                        )}
                      {selectedVoucher?.discountType === 'FREESHIP' &&
                        !Number(selectedVoucher?.discountValue || 0) &&
                        shippingFee === 0 && (
                        <div className="mt-1.5 text-[11px] text-[#D97706]">
                          Lưu ý: Khu vực hiện tại đã miễn phí ship (0 ₫), bạn nên giữ voucher này
                          cho đơn giao TP.HCM.
                        </div>
                      )}
                    </>
                  )}

                  {/* Gợi ý nhanh các chiến dịch voucher đang mở từ cửa hàng */}
                  {availableCampaigns.filter((c) => !c.userClaimed).length > 0 && (
                    <div className="mt-3 border-t border-[#F0DFCE] pt-2.5">
                      <div className="mb-1.5 text-[11px] font-bold text-[#B45309]">
                        Mã ưu đãi đang mở — bấm để lưu &amp; dùng ngay:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {availableCampaigns
                          .filter((c) => !c.userClaimed)
                          .slice(0, 4)
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              disabled={claimingCode}
                              onClick={() => handleApplyPromoCode({ campaignId: c.id })}
                              className="cursor-pointer rounded-lg border border-dashed border-[#E59858] bg-white px-2.5 py-1 text-left text-[11px] transition hover:bg-[#FFF3E6]"
                            >
                              <span className="font-mono font-bold text-[#C53048]">{c.code}</span>
                              <span className="ml-1 text-[#5C3D35]">• {c.title}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Chi tiết chi phí */}
              <div className="mt-5 space-y-2 border-t border-[#F0E3D6] pt-4 text-sm">
                {hasStandard && (
                  <>
                    <div className="flex justify-between text-[#6E4D42]">
                      <span>Tiền bánh có giá</span>
                      <strong>{subtotal.toLocaleString('vi-VN')} ₫</strong>
                    </div>

                    <div className="flex justify-between text-[#6E4D42]">
                      <span>Phí vận chuyển</span>
                      <strong className={shippingFee === 0 ? 'text-[#2F7A4D]' : ''}>
                        {isUnsupportedArea
                          ? 'Không hỗ trợ'
                          : shippingFee === 0
                            ? 'Miễn phí (0 ₫)'
                            : `${shippingFee.toLocaleString('vi-VN')} ₫`}
                      </strong>
                    </div>

                    {paymentMethod === 'COD' && (
                      <div className="flex justify-between text-[#6E4D42]">
                        <span>Phí thu hộ (COD)</span>
                        <strong>{codFee.toLocaleString('vi-VN')} ₫</strong>
                      </div>
                    )}

                    {discountAmount > 0 && (
                      <div className="flex justify-between text-[#2F7A4D]">
                        <span>Giảm giá ({selectedVoucher?.code})</span>
                        <strong>-{discountAmount.toLocaleString('vi-VN')} ₫</strong>
                      </div>
                    )}
                  </>
                )}

                <div className="flex items-center justify-between border-t border-[#F0E3D6] pt-3">
                  <span className="font-bold text-[#4A2C2A]">Tổng thanh toán ngay</span>
                  <span className="font-price text-3xl font-bold italic text-[#C53048]">
                    {totalPayNow.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              </div>

              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={submitting}
                disabled={isUnsupportedArea}
                className="mt-5 !h-12 !rounded-full !text-base !font-semibold"
              >
                {isUnsupportedArea
                  ? 'Khu vực ngoài phạm vi giao bánh'
                  : hasStandard
                    ? 'Xác nhận thanh toán & Đặt bánh'
                    : 'Gửi yêu cầu bánh custom cho shop'}
              </Button>
            </div>
          </div>
        </div>
      </Form>
    </div>
  );
}