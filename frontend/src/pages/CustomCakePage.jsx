import { useState, useRef, useEffect } from 'react';
import { Button, Input, InputNumber, Select, Modal, message } from 'antd';
import {
  UploadOutlined,
  DeleteOutlined,
  ShoppingCartOutlined,
  ThunderboltOutlined,
  PictureOutlined,
} from '@ant-design/icons';
import { customCakeApi } from '../api/customCakeApi';
import CakeStripBanner from '../components/common/CakeStripBanner';
import lhLogo from '../assets/lh-logo.jpg';

const { TextArea } = Input;

const BASE_CUSTOM_PRICE = 300000;
const INSCRIPTION_FEE = 10000;
const REFERENCE_IMAGE_FEE = 30000;
const CUSTOM_COLOR_FEE = 25000;

const CAKE_SIZES = [
  { value: '14cm (Mini - 2 đến 4 người)', label: '14cm — Mini (2–4 người)', short: '14cm', extraPrice: 30000 },
  { value: '16cm (Tiêu chuẩn - 4 đến 6 người)', label: '16cm — Tiêu chuẩn (4–6 người)', short: '16cm', extraPrice: 60000 },
  { value: '20cm (Vừa - 8 đến 10 người)', label: '20cm — Vừa (8–10 người)', short: '20cm', extraPrice: 120000 },
  { value: '24cm (Lớn - 12 đến 16 người)', label: '24cm — Lớn (12–16 người)', short: '24cm', extraPrice: 200000 },
  { value: 'Bánh 2 tầng (16cm + 24cm)', label: 'Bánh 2 tầng (16cm + 24cm)', short: '2 tầng', extraPrice: 380000 },
];

const CAKE_TYPES = [
  { value: 'Bánh Kem Tươi Vani', extraPrice: 20000 },
  { value: 'Bánh Bắp Kem Phô Mai', extraPrice: 40000 },
  { value: 'Cheese Cake', extraPrice: 70000 },
  { value: 'Mousse Dâu / Chanh Dây', extraPrice: 60000 },
  { value: 'Tiramisu Ý', extraPrice: 80000 },
  { value: 'Gateaux Socola', extraPrice: 50000 },
  { value: 'Bánh Kem Matcha', extraPrice: 50000 },
  { value: 'Bánh Rau Câu Nghệ Thuật', extraPrice: 30000 },
];

const COLOR_PRESETS = [
  { name: 'Trắng Kem', hex: '#FFF9F0', border: '#E4D2BE', extraPrice: 10000 },
  { name: 'Hồng Pastel', hex: '#F9D1DC', border: '#E8A5B8', extraPrice: 15000 },
  { name: 'Vàng Bơ', hex: '#FCEBB6', border: '#E5CA7B', extraPrice: 15000 },
  { name: 'Xanh Mint', hex: '#D3F0E3', border: '#95CEB5', extraPrice: 15000 },
  { name: 'Xanh Baby', hex: '#D5E9FA', border: '#98C4EC', extraPrice: 15000 },
  { name: 'Tím Lavender', hex: '#E6D9F7', border: '#BC9FE6', extraPrice: 15000 },
  { name: 'Nâu Socola', hex: '#7A4B3A', border: '#573225', extraPrice: 25000 },
  { name: 'Đỏ Nhung', hex: '#C93848', border: '#9B2432', extraPrice: 25000 },
];

const formatExtra = (amount) => `+${Number(amount || 0).toLocaleString('vi-VN')} ₫`;

const compressImageToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
      img.onload = () => {
        const MAX_DIM = 900;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

export default function CustomCakePage({
  user,
  onAddToCart,
  onRequireLogin,
  initialDesign,
  onClearInitialDesign,
}) {
  const fileInputRef = useRef(null);

  const [referenceImage, setReferenceImage] = useState('');
  const [imageName, setImageName] = useState('');
  const [size, setSize] = useState(CAKE_SIZES[0].value);
  const [cakeType, setCakeType] = useState(CAKE_TYPES[0].value);
  const [selectedColor, setSelectedColor] = useState(COLOR_PRESETS[0]);
  const [customColorText, setCustomColorText] = useState('');
  const [inscription, setInscription] = useState('');
  const [otherNotes, setOtherNotes] = useState('');
  const [desiredPrice, setDesiredPrice] = useState(BASE_CUSTOM_PRICE);
  const [hasCustomPriceOverride, setHasCustomPriceOverride] = useState(false);

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [directName, setDirectName] = useState(user?.fullName || '');
  const [directPhone, setDirectPhone] = useState(user?.phone || '');
  const [directAddress, setDirectAddress] = useState('');

  useEffect(() => {
    if (!initialDesign) return;
    setReferenceImage(initialDesign.referenceImage || '');
    setImageName(initialDesign.referenceImage ? 'Mẫu bánh đã lưu' : '');
    if (initialDesign.size) setSize(initialDesign.size);
    if (initialDesign.cakeType) setCakeType(initialDesign.cakeType);
    if (initialDesign.color) {
      const matched = COLOR_PRESETS.find((c) => c.name === initialDesign.color);
      if (matched) {
        setSelectedColor(matched);
        setCustomColorText('');
      } else {
        setCustomColorText(initialDesign.color);
      }
    }
    setInscription(initialDesign.inscription || '');
    setOtherNotes(initialDesign.otherNotes || '');
    if (initialDesign.desiredPrice) {
      setDesiredPrice(Math.max(BASE_CUSTOM_PRICE, Number(initialDesign.desiredPrice)));
      setHasCustomPriceOverride(true);
    } else {
      setHasCustomPriceOverride(false);
    }
    message.info('Đã nạp sẵn kiểu bánh trước đó — bạn có thể chỉnh thêm hoặc bấm Đặt hàng ngay!');
    onClearInitialDesign?.();
  }, [initialDesign, onClearInitialDesign]);

  const finalColorName = customColorText.trim() || selectedColor.name;
  const isDarkColor = ['#7A4B3A', '#C93848'].includes(selectedColor.hex);

  const sizeExtra = CAKE_SIZES.find((s) => s.value === size)?.extraPrice ?? 0;
  const cakeTypeExtra = CAKE_TYPES.find((t) => t.value === cakeType)?.extraPrice ?? 0;
  const colorExtra = customColorText.trim() ? CUSTOM_COLOR_FEE : (selectedColor?.extraPrice ?? 0);
  const inscriptionExtra = inscription.trim() ? INSCRIPTION_FEE : 0;
  const imageExtra = referenceImage ? REFERENCE_IMAGE_FEE : 0;
  const optionsExtraTotal = sizeExtra + cakeTypeExtra + colorExtra + inscriptionExtra + imageExtra;
  const calculatedTotalPrice = BASE_CUSTOM_PRICE + optionsExtraTotal;

  useEffect(() => {
    if (!hasCustomPriceOverride) {
      setDesiredPrice(calculatedTotalPrice);
    }
  }, [calculatedTotalPrice, hasCustomPriceOverride]);

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      message.error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      message.error('Dung lượng ảnh tối đa là 10MB.');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setReferenceImage(dataUrl);
      setImageName(file.name);
    } catch (err) {
      message.error(err.message || 'Không thể xử lý ảnh tải lên.');
    }
  };

  const handlePickBannerCake = (cake) => {
    if (!cake?.image) return;
    setReferenceImage(cake.image);
    setImageName(`Mẫu tham khảo: ${cake.name}`);
    message.success(`Đã chọn "${cake.name}" làm ảnh mẫu tham khảo!`);
  };

  const handleRemoveImage = () => {
    setReferenceImage('');
    setImageName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validateDesign = () => {
    if (!desiredPrice || desiredPrice < BASE_CUSTOM_PRICE) {
      message.warning(`Mức giá tối thiểu cho bánh thiết kế là ${BASE_CUSTOM_PRICE.toLocaleString('vi-VN')} ₫.`);
      return false;
    }
    return true;
  };

  const handleAddDesignToCart = () => {
    if (!validateDesign()) return;
    const shortSize = CAKE_SIZES.find((s) => s.value === size)?.short || size;

    onAddToCart(
      {
        id: `custom-${Date.now()}`,
        isCustom: true,
        name: `Bánh thiết kế: ${cakeType} (${shortSize})`,
        priceNumber: Number(desiredPrice),
        priceText: `${Number(desiredPrice).toLocaleString('vi-VN')} ₫`,
        image: referenceImage || lhLogo,
        stock: 99,
        isOutOfStock: false,
        categoryLabel: 'Thiết kế riêng',
        customSpecs: {
          size,
          cakeType,
          color: finalColorName,
          inscription: inscription.trim() || 'Không ghi chữ',
          otherNotes: otherNotes.trim() || 'Không có',
          hasReferenceImage: Boolean(referenceImage),
        },
      },
      1
    );
  };

  useEffect(() => {
    setDirectName(user?.fullName || '');
    setDirectPhone(user?.phone || '');
  }, [user?.id, user?.fullName, user?.phone]);

  const handleOpenOrderModal = () => {
    if (!user) {
      if (onRequireLogin) {
        onRequireLogin();
      } else {
        message.warning('Vui lòng đăng nhập tài khoản để gửi yêu cầu thiết kế bánh riêng.');
      }
      return;
    }
    if (!validateDesign()) return;
    setDirectName((prev) => prev || user?.fullName || '');
    setDirectPhone((prev) => prev || user?.phone || '');
    setOrderModalOpen(true);
  };

  const handleSubmitDirectOrder = async () => {
    if (!directPhone.trim() || !directAddress.trim()) {
      message.warning('Vui lòng nhập số điện thoại và địa chỉ giao bánh để shop tiện liên hệ báo giá.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await customCakeApi.createOrder({
        referenceImage: referenceImage || null,
        size,
        cakeType,
        color: finalColorName,
        inscription: inscription.trim(),
        otherNotes: otherNotes.trim(),
        desiredPrice: Number(desiredPrice),
        recipientName: directName.trim() || user?.fullName || '',
        recipientPhone: directPhone.trim(),
        deliveryAddress: directAddress.trim(),
        deliveryTime: null,
      });

      message.success(data.message || 'Đã gửi yêu cầu bánh thiết kế! Vui lòng chờ shop báo giá.');
      setOrderModalOpen(false);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi yêu cầu thiết kế bánh.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-5">
      {/* DẢI 4 ẢNH BÁNH SẮC NÉT (KHÔNG BLUR), CÓ TÊN TRÊN MỖI ẢNH, TỰ ĐỔI MỖI 7S */}
      <CakeStripBanner
        variant="custom"
        intervalMs={7000}
        onCakeClick={handlePickBannerCake}
      />

      {/* NỘI DUNG THIẾT KẾ GỌN GÀNG */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* CỘT TRÁI: BIỂU MẪU */}
        <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs sm:p-6 lg:col-span-7">
          <h2 className="font-serif text-xl font-bold text-[#4A2C2A]">
            Thông Tin Chiếc Bánh Của Bạn
          </h2>

          <div className="mt-5 space-y-4">
            {/* Tải ảnh mẫu */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#6E4D42]">
                  Ảnh mẫu tham khảo (tải lên hoặc nhấn chọn từ dải ảnh phía trên)
                </label>
                <span className="text-[11px] font-medium text-[#C87D55]">
                  {referenceImage ? `+${REFERENCE_IMAGE_FEE.toLocaleString('vi-VN')} ₫` : `+${REFERENCE_IMAGE_FEE.toLocaleString('vi-VN')} ₫ nếu chọn`}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />

              {!referenceImage ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#DFC3AB] bg-[#FCF7F1] px-4 py-4 text-sm font-medium text-[#6E4D42] transition hover:border-[#C87D55] hover:text-[#C87D55]"
                >
                  <UploadOutlined className="text-base" />
                  Tải ảnh mẫu bánh từ thiết bị
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE1D3] bg-[#FCF7F1] p-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={referenceImage}
                      alt="Ảnh mẫu"
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 shrink-0 rounded-lg object-cover"
                    />
                    <span className="truncate text-xs font-medium text-[#4A2C2A]">
                      {imageName || 'Đã chọn ảnh mẫu'}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      size="small"
                      icon={<PictureOutlined />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Đổi
                    </Button>
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={handleRemoveImage}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Kích thước & Loại bánh */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                  Kích thước
                </label>
                <Select
                  size="large"
                  value={size}
                  onChange={setSize}
                  className="w-full"
                  options={CAKE_SIZES.map((s) => ({
                    value: s.value,
                    label: `${s.label} (${formatExtra(s.extraPrice)})`,
                  }))}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                  Loại bánh
                </label>
                <Select
                  size="large"
                  value={cakeType}
                  onChange={setCakeType}
                  className="w-full"
                  options={CAKE_TYPES.map((t) => ({
                    value: t.value,
                    label: `${t.value} (${formatExtra(t.extraPrice)})`,
                  }))}
                />
              </div>
            </div>

            {/* Màu sắc */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold text-[#6E4D42]">Màu sắc chủ đạo</label>
                <span className="text-xs font-medium text-[#C87D55]">
                  {finalColorName} ({formatExtra(colorExtra)})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {COLOR_PRESETS.map((c) => {
                  const active = !customColorText.trim() && selectedColor.name === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      title={`${c.name} (${formatExtra(c.extraPrice)})`}
                      onClick={() => {
                        setSelectedColor(c);
                        setCustomColorText('');
                      }}
                      className={`h-7 w-7 cursor-pointer rounded-full border-2 transition ${
                        active ? 'scale-110 ring-2 ring-[#C87D55] ring-offset-2' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex, borderColor: c.border }}
                    />
                  );
                })}

                <Input
                  size="middle"
                  value={customColorText}
                  onChange={(e) => setCustomColorText(e.target.value)}
                  placeholder={`Hoặc nhập màu khác (+${CUSTOM_COLOR_FEE.toLocaleString('vi-VN')} ₫)...`}
                  className="min-w-[160px] flex-1 !rounded-lg !border-[#E4CEBA]"
                />
              </div>
            </div>

            {/* Nhãn ghi & Giá mong muốn */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#6E4D42]">
                    Nhãn / Chữ ghi trên bánh
                  </label>
                  <span className="text-[11px] font-medium text-[#C87D55]">
                    {inscription.trim() ? `+${INSCRIPTION_FEE.toLocaleString('vi-VN')} ₫` : `+${INSCRIPTION_FEE.toLocaleString('vi-VN')} ₫ nếu ghi`}
                  </span>
                </div>
                <Input
                  size="large"
                  maxLength={80}
                  value={inscription}
                  onChange={(e) => setInscription(e.target.value)}
                  placeholder="VD: Happy Birthday..."
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#6E4D42]">
                    Tổng giá dự kiến / thương lượng
                  </label>
                  {hasCustomPriceOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setHasCustomPriceOverride(false);
                        setDesiredPrice(calculatedTotalPrice);
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-[#C87D55] underline hover:text-[#4A2C2A]"
                    >
                      Tính lại ({calculatedTotalPrice.toLocaleString('vi-VN')} ₫)
                    </button>
                  )}
                </div>
                <InputNumber
                  size="large"
                  min={BASE_CUSTOM_PRICE}
                  max={10000000}
                  step={10000}
                  value={desiredPrice}
                  onChange={(val) => {
                    setHasCustomPriceOverride(true);
                    setDesiredPrice(val || BASE_CUSTOM_PRICE);
                  }}
                  formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                  parser={(value) => Number((value || '').replace(/\./g, ''))}
                  addonAfter="₫"
                  className="!w-full"
                />
              </div>
            </div>

            {/* Yêu cầu khác */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                Yêu cầu khác
              </label>
              <TextArea
                rows={2}
                maxLength={400}
                value={otherNotes}
                onChange={(e) => setOtherNotes(e.target.value)}
                placeholder="Ít ngọt, thêm dâu tây, tặng nến số..."
              />
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: XEM TRƯỚC & ĐẶT HÀNG */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-col items-center">
              {referenceImage ? (
                <div className="relative h-44 w-44 overflow-hidden rounded-full border-4 border-[#F4E4D5] bg-[#FCF7F1]">
                  <img
                    src={referenceImage}
                    alt="Xem trước bánh"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {inscription.trim() && (
                    <div className="absolute right-2 bottom-3 left-2 rounded-full bg-white/90 px-2.5 py-0.5 text-center font-serif text-xs font-bold text-[#4A2C2A] shadow-xs">
                      {inscription.trim()}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className="flex h-44 w-44 flex-col items-center justify-center rounded-full border-4 border-[#FCF7F1] p-5 text-center shadow-inner transition-colors"
                  style={{
                    backgroundColor: selectedColor.hex,
                    outline: `1.5px dashed ${selectedColor.border}`,
                    outlineOffset: '-10px',
                  }}
                >
                  <span
                    className={`font-serif text-sm font-bold leading-snug ${
                      isDarkColor ? 'text-[#FFF7EE]' : 'text-[#4A2C2A]'
                    }`}
                  >
                    {inscription.trim() || 'Chữ trên mặt bánh'}
                  </span>
                  <span
                    className={`mt-1 text-[11px] ${
                      isDarkColor ? 'text-white/80' : 'text-[#7A5B50]'
                    }`}
                  >
                    {cakeType}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-5 space-y-2 border-t border-[#F2E6DA] pt-4 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#8C6B5E]">Giá cơ bản (bánh custom)</span>
                <span className="font-semibold text-[#4A2C2A]">
                  {BASE_CUSTOM_PRICE.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#8C6B5E]">Kích thước</span>
                <span className="text-right font-semibold text-[#4A2C2A]">
                  {size}
                  {sizeExtra > 0 && (
                    <span className="ml-1 text-[#C87D55]">(+{sizeExtra.toLocaleString('vi-VN')} ₫)</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#8C6B5E]">Loại bánh</span>
                <span className="text-right font-semibold text-[#4A2C2A]">
                  {cakeType}
                  {cakeTypeExtra > 0 && (
                    <span className="ml-1 text-[#C87D55]">(+{cakeTypeExtra.toLocaleString('vi-VN')} ₫)</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#8C6B5E]">Màu sắc</span>
                <span className="text-right font-semibold text-[#4A2C2A]">
                  {finalColorName}
                  {colorExtra > 0 && (
                    <span className="ml-1 text-[#C87D55]">(+{colorExtra.toLocaleString('vi-VN')} ₫)</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#8C6B5E]">Nhãn ghi</span>
                <span className="truncate text-right font-semibold text-[#4A2C2A]">
                  {inscription.trim() || '—'}
                  {inscriptionExtra > 0 && (
                    <span className="ml-1 text-[#C87D55]">(+{inscriptionExtra.toLocaleString('vi-VN')} ₫)</span>
                  )}
                </span>
              </div>
              {imageExtra > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#8C6B5E]">Ảnh mẫu thiết kế riêng</span>
                  <span className="font-semibold text-[#C87D55]">
                    +{imageExtra.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-1 border-t border-[#F2E6DA] pt-3">
              <div className="flex items-center justify-between text-xs text-[#8C6B5E]">
                <span>Phụ phí các option đã chọn</span>
                <span className="font-semibold text-[#C87D55]">
                  +{optionsExtraTotal.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6E4D42]">Tổng giá dự kiến</span>
                <span className="font-price text-2xl font-bold italic text-[#C53048]">
                  {Number(desiredPrice || 0).toLocaleString('vi-VN')} ₫
                </span>
              </div>
            </div>

            <div className="mt-5 flex gap-2.5">
              <Button
                size="large"
                icon={<ShoppingCartOutlined />}
                onClick={handleAddDesignToCart}
                className="!h-11 !flex-1 !rounded-full !border-[#C87D55] !font-semibold !text-[#C87D55]"
              >
                Thêm giỏ
              </Button>
              <Button
                type="primary"
                size="large"
                icon={<ThunderboltOutlined />}
                onClick={handleOpenOrderModal}
                className="!h-11 !flex-1 !rounded-full !font-semibold"
              >
                Đặt hàng
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* POPUP PREVIEW XÁC NHẬN THIẾT KẾ BÁNH (KHÔNG NHẬP ĐỊA CHỈ) */}
      <Modal
        open={orderModalOpen}
        onCancel={() => {
          if (!submitting) setOrderModalOpen(false);
        }}
        footer={null}
        centered
        width={480}
        title={
          <span className="font-serif text-lg font-bold text-[#4A2C2A]">
            Xem lại thiết kế bánh của bạn
          </span>
        }
      >
        <div className="space-y-4 pt-2">
          {/* Xem trước hình ảnh hoặc màu bánh */}
          <div className="flex justify-center">
            {referenceImage ? (
              <div className="relative h-44 w-44 overflow-hidden rounded-2xl border-2 border-[#EFE1D3] bg-[#FCF7F1]">
                <img
                  src={referenceImage}
                  alt="Ảnh mẫu bánh"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                {inscription.trim() && (
                  <div className="absolute right-2 bottom-2 left-2 rounded-full bg-white/90 px-2.5 py-0.5 text-center font-serif text-xs font-bold text-[#4A2C2A]">
                    {inscription.trim()}
                  </div>
                )}
              </div>
            ) : (
              <div
                className="flex h-36 w-36 flex-col items-center justify-center rounded-full border-4 border-[#FCF7F1] p-4 text-center shadow-inner"
                style={{
                  backgroundColor: selectedColor.hex,
                  outline: `1.5px dashed ${selectedColor.border}`,
                  outlineOffset: '-8px',
                }}
              >
                <span
                  className={`font-serif text-xs font-bold leading-snug ${
                    isDarkColor ? 'text-[#FFF7EE]' : 'text-[#4A2C2A]'
                  }`}
                >
                  {inscription.trim() || 'Không ghi chữ'}
                </span>
                <span
                  className={`mt-1 text-[10px] ${
                    isDarkColor ? 'text-white/80' : 'text-[#7A5B50]'
                  }`}
                >
                  {cakeType}
                </span>
              </div>
            )}
          </div>

          {/* Tóm tắt toàn bộ thông số đã chọn */}
          <div className="space-y-2 rounded-2xl bg-[#FCF7F1] p-4 text-xs text-[#4A2C2A]">
            <div className="flex justify-between gap-3">
              <span className="text-[#8C6B5E]">Loại bánh</span>
              <strong className="text-right">{cakeType}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#8C6B5E]">Kích thước</span>
              <strong className="text-right">{size}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#8C6B5E]">Màu sắc chủ đạo</span>
              <strong className="text-right">{finalColorName}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#8C6B5E]">Chữ ghi trên bánh</span>
              <strong className="text-right">{inscription.trim() || 'Không ghi chữ'}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#8C6B5E]">Giá mong muốn</span>
              <strong className="text-sm text-[#C53048]">
                {Number(desiredPrice || 0).toLocaleString('vi-VN')} ₫
              </strong>
            </div>
            {otherNotes.trim() && (
              <div className="border-t border-[#EAD8C7] pt-2">
                <div className="text-[#8C6B5E]">Yêu cầu khác:</div>
                <div className="mt-0.5 font-medium">{otherNotes.trim()}</div>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-[#EFE1D3] bg-white p-3.5 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                placeholder="Tên người nhận"
                value={directName}
                onChange={(e) => setDirectName(e.target.value)}
              />
              <Input
                placeholder="Số điện thoại liên hệ *"
                value={directPhone}
                onChange={(e) => setDirectPhone(e.target.value)}
              />
            </div>
            <Input
              placeholder="Địa chỉ giao bánh (VD: 123 Đại lộ Bình Dương, Thủ Dầu Một) *"
              value={directAddress}
              onChange={(e) => setDirectAddress(e.target.value)}
            />
          </div>

          <p className="text-center text-[11px] text-[#8C6B5E]">
            Sau khi gửi, cửa hàng sẽ xem mẫu và gửi báo giá lại để bạn xác nhận duyệt đơn.
          </p>

          {/* 2 nút Hủy và Gửi yêu cầu */}
          <div className="flex justify-end gap-2.5 pt-1">
            <Button
              size="large"
              disabled={submitting}
              onClick={() => setOrderModalOpen(false)}
              className="!h-10 !rounded-full !px-5"
            >
              Hủy
            </Button>
            <Button
              type="primary"
              size="large"
              loading={submitting}
              onClick={handleSubmitDirectOrder}
              className="!h-10 !rounded-full !px-6 !font-semibold"
            >
              Gửi yêu cầu
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}