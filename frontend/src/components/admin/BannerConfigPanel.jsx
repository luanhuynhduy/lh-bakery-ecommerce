import { useEffect, useState } from 'react';
import {
  Button,
  Input,
  Popconfirm,
  Select,
  Spin,
  Switch,
  Tag,
  Upload,
  message,
} from 'antd';
import {
  ArrowDownOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EyeOutlined,
  PictureOutlined,
  PlusOutlined,
  SaveOutlined,
  UndoOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { adminApi } from '../../api/adminApi';
import CakeStripBanner from '../common/CakeStripBanner';

const TARGET_OPTIONS = [
  { value: 'all', label: 'Tất cả sản phẩm' },
  { value: 'sale', label: 'Bánh đang khuyến mãi' },
  { value: 'hot', label: 'Bánh bán chạy (Hot)' },
  { value: 'new', label: 'Bánh mới ra lò' },
  { value: 'minigame', label: 'Trang Minigame săn Voucher' },
  { value: 'custom-cake', label: 'Trang Thiết kế bánh Custom' },
];

const compressBannerImage = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
      img.onload = () => {
        const MAX_W = 1400;
        const MAX_H = 900;
        let { width, height } = img;
        const ratio = Math.min(1, MAX_W / width, MAX_H / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

export default function BannerConfigPanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bannerConfig, setBannerConfig] = useState(null);
  const [presets, setPresets] = useState([]);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);

  useEffect(() => {
    let active = true;
    adminApi
      .getBannerConfig()
      .then(({ data }) => {
        if (!active) return;
        setBannerConfig(data.config);
        setPresets(data.presets || []);
        setPreviewSlideIdx(0);
      })
      .catch((err) => {
        if (active) message.error(err.response?.data?.message || 'Không thể tải cấu hình Banner.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const applyPreset = (preset) => {
    const cloned = JSON.parse(JSON.stringify(preset));
    setBannerConfig(cloned);
    setPreviewSlideIdx(0);
    message.info(`Đã nạp mẫu chủ đề "${preset.themeName}". Nhấn "Lưu & Áp dụng" để xuất bản lên Trang chủ!`);
  };

  const updateSideCard = (patch) => {
    setBannerConfig((prev) => ({
      ...prev,
      sideCard: {
        ...prev.sideCard,
        ...patch,
      },
    }));
  };

  const updateSlide = (idx, patch) => {
    setBannerConfig((prev) => {
      const nextSlides = [...(prev.slides || [])];
      nextSlides[idx] = { ...nextSlides[idx], ...patch };
      return { ...prev, slides: nextSlides };
    });
  };

  const addSlide = () => {
    setBannerConfig((prev) => {
      const slides = prev.slides || [];
      if (slides.length >= 8) {
        message.warning('Tối đa 8 slide banner.');
        return prev;
      }
      const nextSlide = {
        id: `slide-${Date.now()}`,
        enabled: true,
        badge: prev.festivalIcon ? `${prev.festivalIcon} Ưu đãi lễ hội` : 'Ưu đãi mới',
        title: 'Tiêu đề Banner lễ hội mới tại LH Bakery',
        desc: 'Mô tả ngắn về chương trình khuyến mãi hoặc bộ sưu tập bánh theo mùa.',
        ctaLabel: 'Khám phá ngay',
        targetTag: 'all',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: prev.sideCard?.accentColor || '#C87D55',
        overlayColor: '#2B1615',
      };
      const next = [...slides, nextSlide];
      setPreviewSlideIdx(next.length - 1);
      return { ...prev, slides: next };
    });
  };

  const removeSlide = (idx) => {
    setBannerConfig((prev) => {
      const slides = prev.slides || [];
      if (slides.length <= 1) {
        message.warning('Cần giữ lại ít nhất 1 slide banner.');
        return prev;
      }
      const next = slides.filter((_, i) => i !== idx);
      setPreviewSlideIdx((cur) => Math.min(cur, next.length - 1));
      return { ...prev, slides: next };
    });
  };

  const moveSlide = (idx, dir) => {
    setBannerConfig((prev) => {
      const slides = [...(prev.slides || [])];
      const target = idx + dir;
      if (target < 0 || target >= slides.length) return prev;
      [slides[idx], slides[target]] = [slides[target], slides[idx]];
      setPreviewSlideIdx(target);
      return { ...prev, slides };
    });
  };

  const handleUploadSlideImage = async (idx, file) => {
    if (!file.type.startsWith('image/')) {
      message.error('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WEBP).');
      return Upload.LIST_IGNORE;
    }
    if (file.size > 8 * 1024 * 1024) {
      message.error('Ảnh gốc tối đa 8MB.');
      return Upload.LIST_IGNORE;
    }
    try {
      const dataUrl = await compressBannerImage(file);
      updateSlide(idx, { imageUrl: dataUrl });
      setPreviewSlideIdx(idx);
      message.success(`Đã tải ảnh banner cho Slide #${idx + 1}!`);
    } catch (err) {
      message.error(err.message || 'Không thể xử lý hình ảnh.');
    }
    return false;
  };

  const handleSave = async () => {
    if (!bannerConfig) return;
    setSaving(true);
    try {
      const { data } = await adminApi.saveBannerConfig(bannerConfig);
      setBannerConfig(data.config);
      message.success(data.message || 'Đã lưu và cập nhật Banner lên Trang chủ!');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể lưu cấu hình Banner.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const { data } = await adminApi.resetBannerConfig();
      setBannerConfig(data.config);
      setPreviewSlideIdx(0);
      message.success(data.message || 'Đã khôi phục Banner mặc định!');
    } catch {
      message.error('Không thể khôi phục Banner mặc định.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !bannerConfig) {
    return (
      <div className="flex justify-center py-16">
        <Spin size="large" />
      </div>
    );
  }

  const enabledSlides = (bannerConfig.slides || []).filter((s) => s.enabled !== false);
  const previewSlides = enabledSlides.length > 0 ? enabledSlides : bannerConfig.slides || [];
  const sideCard = bannerConfig.sideCard || {};
  const sideAccent = sideCard.accentColor || '#C87D55';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D3] pb-4">
        <div>
          <h3 className="font-serif text-xl font-bold text-[#4A2C2A]">
            Cấu Hình Banner &amp; Chủ Đề Lễ Hội Trang Chủ
          </h3>
          <p className="text-xs text-[#8C6B5E]">
            Chọn nhanh chủ đề lễ hội (Tết, Noel, Trung Thu, Valentine, 8/3, Halloween...) hoặc tự tải ảnh &amp; thiết kế banner theo dịp bất kỳ.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Popconfirm
            title="Khôi phục Banner trang chủ về giao diện mặc định?"
            okText="Khôi phục"
            cancelText="Hủy"
            onConfirm={handleReset}
          >
            <Button icon={<UndoOutlined />} loading={saving} className="!rounded-full">
              Mặc định
            </Button>
          </Popconfirm>

          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            onClick={handleSave}
            className="!rounded-full !font-semibold"
          >
            Lưu &amp; Áp Dụng Lên Trang Chủ
          </Button>
        </div>
      </div>

      {/* 1. BỘ CHỦ ĐỀ LỄ HỘI DỰNG SẴN 1-CHẠM */}
      <div className="rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-bold tracking-wider text-[#4A2C2A] uppercase">
            Chọn Nhanh Chủ Đề Lễ Hội (1 Chạm)
          </span>
          <Tag color="gold" style={{ margin: 0, borderRadius: 999 }}>
            Đang chọn: {bannerConfig.festivalIcon} {bannerConfig.themeName}
          </Tag>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {presets.map((preset) => {
            const isSelected = bannerConfig.themeKey === preset.themeKey;
            return (
              <button
                key={preset.themeKey}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`flex cursor-pointer flex-col items-start rounded-xl border-2 p-2.5 text-left transition ${
                  isSelected
                    ? 'border-[#C87D55] bg-white shadow-xs'
                    : 'border-[#EAD9C8] bg-white/80 hover:border-[#C87D55]'
                }`}
              >
                <span className="text-xl leading-none">{preset.festivalIcon}</span>
                <span className="mt-1.5 line-clamp-2 text-[11px] font-bold text-[#3F2722]">
                  {preset.themeName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. KHUNG XEM TRƯỚC TRỰC TIẾP (LIVE PREVIEW) */}
      <div className="rounded-2xl border border-[#DFC7B2] bg-[#FAF6F2] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-[#4A2C2A]">
            <EyeOutlined className="text-[#C87D55]" />
            Xem Trước Giao Diện Trang Chủ (Live Preview)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(bannerConfig.slides || []).map((sl, i) => (
              <button
                key={sl.id || i}
                type="button"
                onClick={() => setPreviewSlideIdx(i)}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  previewSlideIdx === i
                    ? 'bg-[#4A2C2A] text-white'
                    : 'border border-[#DEC7B2] bg-white text-[#5C3D35]'
                }`}
              >
                Slide #{i + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#EAD8C7] bg-[#FAF6F2]">
          {bannerConfig.showAnnouncement && bannerConfig.festivalAnnouncement && (
            <div
              className="px-4 py-1.5 text-center text-xs font-semibold"
              style={{
                backgroundColor: bannerConfig.announcementBg || '#4A2C2A',
                color: bannerConfig.announcementTextColor || '#FFF7EE',
              }}
            >
              {bannerConfig.festivalAnnouncement}
            </div>
          )}

          <div className="grid grid-cols-1 items-stretch gap-4 p-4 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <CakeStripBanner
                variant="home"
                promoSlides={previewSlides}
                forceSlideIndex={previewSlideIdx}
              />
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#EAD9C8] bg-white p-5 lg:col-span-4">
              <div>
                <span
                  className="inline-block rounded-md px-2.5 py-1 text-[11px] font-semibold"
                  style={{ backgroundColor: `${sideAccent}18`, color: sideAccent }}
                >
                  {sideCard.badge}
                </span>
                <h4 className="mt-2.5 font-serif text-lg leading-snug font-bold text-[#3F2722]">
                  {sideCard.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#7D6056]">{sideCard.desc}</p>
              </div>
              <div className="mt-4 space-y-2">
                <div
                  style={{ backgroundColor: sideAccent }}
                  className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white"
                >
                  <span>{sideCard.primaryCtaLabel || 'Xem thực đơn'}</span>
                  <ArrowRightOutlined />
                </div>
                {sideCard.secondaryCtaLabel && (
                  <div className="flex items-center justify-between rounded-xl border border-[#EAD9C8] bg-[#FAF6F2] px-3.5 py-2 text-xs font-semibold text-[#5C3D35]">
                    <span>{sideCard.secondaryCtaLabel}</span>
                    <ArrowRightOutlined />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. CÀI ĐẶT THANH THÔNG BÁO LỄ HỘI & THẺ CHÀO MỪNG BÊN PHẢI */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#EFE1D3] bg-white p-4">
          <div className="flex items-center justify-between border-b border-[#F2E6DA] pb-2.5">
            <span className="font-serif text-base font-bold text-[#4A2C2A]">
              Thanh Thông Báo Lễ Hội Đầu Trang
            </span>
            <Switch
              checked={Boolean(bannerConfig.showAnnouncement)}
              onChange={(checked) =>
                setBannerConfig((p) => ({ ...p, showAnnouncement: checked }))
              }
              checkedChildren="Đang hiện"
              unCheckedChildren="Đang ẩn"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Biểu tượng</label>
              <Input
                value={bannerConfig.festivalIcon}
                onChange={(e) =>
                  setBannerConfig((p) => ({ ...p, festivalIcon: e.target.value }))
                }
                placeholder="🎄"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                Tên chủ đề hiện tại
              </label>
              <Input
                value={bannerConfig.themeName}
                onChange={(e) =>
                  setBannerConfig((p) => ({
                    ...p,
                    themeName: e.target.value,
                    themeKey: 'CUSTOM',
                  }))
                }
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
              Nội dung thanh thông báo đầu trang
            </label>
            <Input.TextArea
              rows={2}
              value={bannerConfig.festivalAnnouncement}
              onChange={(e) =>
                setBannerConfig((p) => ({ ...p, festivalAnnouncement: e.target.value }))
              }
              placeholder="VD: 🎄 MERRY CHRISTMAS: Đặt bánh Giáng Sinh giảm đến 25%..."
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Màu nền thanh</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={bannerConfig.announcementBg || '#4A2C2A'}
                  onChange={(e) =>
                    setBannerConfig((p) => ({ ...p, announcementBg: e.target.value }))
                  }
                  className="h-8 w-10 cursor-pointer rounded border border-[#DEC7B2]"
                />
                <Input
                  size="small"
                  value={bannerConfig.announcementBg}
                  onChange={(e) =>
                    setBannerConfig((p) => ({ ...p, announcementBg: e.target.value }))
                  }
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Màu chữ</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={bannerConfig.announcementTextColor || '#FFF7EE'}
                  onChange={(e) =>
                    setBannerConfig((p) => ({ ...p, announcementTextColor: e.target.value }))
                  }
                  className="h-8 w-10 cursor-pointer rounded border border-[#DEC7B2]"
                />
                <Input
                  size="small"
                  value={bannerConfig.announcementTextColor}
                  onChange={(e) =>
                    setBannerConfig((p) => ({ ...p, announcementTextColor: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {/* Thẻ chào mừng bên phải Banner */}
        <div className="space-y-3 rounded-2xl border border-[#EFE1D3] bg-white p-4">
          <div className="border-b border-[#F2E6DA] pb-2.5 font-serif text-base font-bold text-[#4A2C2A]">
            Thẻ Chào Mừng Cạnh Banner (Bên Phải)
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Nhãn nhỏ</label>
              <Input
                value={sideCard.badge}
                onChange={(e) => updateSideCard({ badge: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Màu nhấn</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={sideAccent}
                  onChange={(e) => updateSideCard({ accentColor: e.target.value })}
                  className="h-8 w-9 shrink-0 cursor-pointer rounded border border-[#DEC7B2]"
                />
                <Input
                  size="small"
                  value={sideCard.accentColor}
                  onChange={(e) => updateSideCard({ accentColor: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Tiêu đề thẻ</label>
            <Input
              value={sideCard.title}
              onChange={(e) => updateSideCard({ title: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Mô tả ngắn</label>
            <Input.TextArea
              rows={2}
              value={sideCard.desc}
              onChange={(e) => updateSideCard({ desc: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Nút chính</label>
              <Input
                size="small"
                value={sideCard.primaryCtaLabel}
                onChange={(e) => updateSideCard({ primaryCtaLabel: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Đích nút chính</label>
              <Select
                size="small"
                value={sideCard.primaryTargetTag}
                options={TARGET_OPTIONS}
                onChange={(val) => updateSideCard({ primaryTargetTag: val })}
                className="w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Nút phụ</label>
              <Input
                size="small"
                value={sideCard.secondaryCtaLabel}
                onChange={(e) => updateSideCard({ secondaryCtaLabel: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">Đích nút phụ</label>
              <Select
                size="small"
                value={sideCard.secondaryTargetTag}
                options={TARGET_OPTIONS}
                onChange={(val) => updateSideCard({ secondaryTargetTag: val })}
                className="w-full"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4. DANH SÁCH SLIDE BANNER */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-serif text-lg font-bold text-[#4A2C2A]">
              Danh Sách Slide Banner Chính ({(bannerConfig.slides || []).length}/8)
            </h4>
            <p className="text-xs text-[#8C6B5E]">
              Có thể tải ảnh banner lễ hội thiết kế sẵn từ máy tính, dán URL ảnh, hoặc để trống ảnh để tự động dùng dải 4 ảnh bánh tươi của tiệm.
            </p>
          </div>
          <Button
            type="dashed"
            icon={<PlusOutlined />}
            onClick={addSlide}
            className="!rounded-full !font-semibold"
          >
            Thêm Slide Banner
          </Button>
        </div>

        {(bannerConfig.slides || []).map((slide, idx) => (
          <div
            key={slide.id || idx}
            className="rounded-2xl border border-[#EFE1D3] bg-white p-4 shadow-2xs"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F4EAE0] pb-2.5">
              <div className="flex items-center gap-2.5">
                <strong className="font-serif text-base text-[#4A2C2A]">
                  Slide #{idx + 1}
                </strong>
                <Switch
                  size="small"
                  checked={slide.enabled !== false}
                  onChange={(checked) => updateSlide(idx, { enabled: checked })}
                  checkedChildren="Hiện"
                  unCheckedChildren="Ẩn"
                />
                <Button
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => setPreviewSlideIdx(idx)}
                  className="!rounded-full text-xs"
                >
                  Xem thử slide này
                </Button>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="small"
                  icon={<ArrowUpOutlined />}
                  disabled={idx === 0}
                  onClick={() => moveSlide(idx, -1)}
                />
                <Button
                  size="small"
                  icon={<ArrowDownOutlined />}
                  disabled={idx === bannerConfig.slides.length - 1}
                  onClick={() => moveSlide(idx, 1)}
                />
                <Popconfirm
                  title="Xóa slide banner này?"
                  okText="Xóa"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => removeSlide(idx)}
                >
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Cột ảnh banner */}
              <div className="space-y-2.5 lg:col-span-5">
                <label className="block text-xs font-bold text-[#5C3D35]">
                  Hình Ảnh Banner (Tùy chọn)
                </label>
                <div className="flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#DFC3AB] bg-[#FCF7F1]">
                  {slide.imageUrl ? (
                    <img
                      src={slide.imageUrl}
                      alt={slide.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="px-4 text-center text-xs text-[#8C6B5E]">
                      <PictureOutlined className="mb-1 block text-xl text-[#C87D55]" />
                      Đang dùng dải 4 ảnh bánh tự động của tiệm
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Upload
                    accept="image/*"
                    showUploadList={false}
                    beforeUpload={(file) => handleUploadSlideImage(idx, file)}
                  >
                    <Button size="small" icon={<UploadOutlined />} className="!rounded-full">
                      Tải ảnh từ máy
                    </Button>
                  </Upload>
                  {slide.imageUrl && (
                    <Button
                      size="small"
                      onClick={() => updateSlide(idx, { imageUrl: '' })}
                      className="!rounded-full"
                    >
                      Dùng dải 4 ảnh bánh
                    </Button>
                  )}
                </div>

                <Input
                  size="small"
                  value={slide.imageUrl}
                  onChange={(e) => updateSlide(idx, { imageUrl: e.target.value })}
                  placeholder="Hoặc dán URL ảnh banner lễ hội..."
                />

                <div className="flex items-center gap-2 pt-1 text-xs text-[#5C3D35]">
                  <Switch
                    size="small"
                    checked={slide.showTextOverlay !== false}
                    onChange={(checked) => updateSlide(idx, { showTextOverlay: checked })}
                  />
                  <span>Hiện lớp chữ &amp; nút bấm lên trên ảnh banner</span>
                </div>
              </div>

              {/* Cột nội dung chữ & màu sắc */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                    Nhãn (Badge)
                  </label>
                  <Input
                    value={slide.badge}
                    onChange={(e) => updateSlide(idx, { badge: e.target.value })}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                    Đích điều hướng khi bấm nút
                  </label>
                  <Select
                    value={slide.targetTag}
                    options={TARGET_OPTIONS}
                    onChange={(val) => updateSlide(idx, { targetTag: val })}
                    className="w-full"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                    Tiêu đề chính
                  </label>
                  <Input
                    value={slide.title}
                    onChange={(e) => updateSlide(idx, { title: e.target.value })}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                    Mô tả ngắn
                  </label>
                  <Input.TextArea
                    rows={2}
                    value={slide.desc}
                    onChange={(e) => updateSlide(idx, { desc: e.target.value })}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                    Chữ trên nút CTA
                  </label>
                  <Input
                    value={slide.ctaLabel}
                    onChange={(e) => updateSlide(idx, { ctaLabel: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                      Màu nhấn
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="color"
                        value={slide.accentColor || '#C87D55'}
                        onChange={(e) => updateSlide(idx, { accentColor: e.target.value })}
                        className="h-8 w-8 shrink-0 cursor-pointer rounded border border-[#DEC7B2]"
                      />
                      <Input
                        size="small"
                        value={slide.accentColor}
                        onChange={(e) => updateSlide(idx, { accentColor: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#6E4D42]">
                      Màu nền phủ
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="color"
                        value={slide.overlayColor || '#2B1615'}
                        onChange={(e) => updateSlide(idx, { overlayColor: e.target.value })}
                        className="h-8 w-8 shrink-0 cursor-pointer rounded border border-[#DEC7B2]"
                      />
                      <Input
                        size="small"
                        value={slide.overlayColor}
                        onChange={(e) => updateSlide(idx, { overlayColor: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
