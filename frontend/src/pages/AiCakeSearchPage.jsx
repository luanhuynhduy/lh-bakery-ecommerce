import { useState, useRef, useEffect } from 'react';
import { Button, Input, Select, Spin, Alert, Tag, Empty, message } from 'antd';
import {
  SearchOutlined,
  UploadOutlined,
  DeleteOutlined,
  GoogleOutlined,
  HighlightOutlined,
} from '@ant-design/icons';
import { aiApi } from '../api/aiApi';
import CakeShapedCard from '../components/product/CakeShapedCard';

const FLAVOR_OPTIONS = [
  'Kem tươi vani',
  'Bắp kem phô mai',
  'Socola',
  'Dâu tây',
  'Matcha trà xanh',
  'Cheese phô mai',
  'Tiramisu cà phê',
  'Mousse trái cây',
  'Rau câu',
  'Bánh nướng bánh quy',
];

const COLOR_OPTIONS = ['Trắng kem', 'Hồng', 'Nâu', 'Vàng', 'Xanh', 'Đỏ', 'Tím'];
const SIZE_OPTIONS = ['14cm (Mini)', '16cm', '20cm', '24cm', '2 tầng'];

export default function AiCakeSearchPage({
  onSelectProduct,
  onQuickOrder,
  onGoCustomCake,
}) {
  const fileInputRef = useRef(null);

  const [previewUrl, setPreviewUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);

  const [descName, setDescName] = useState('');
  const [descFlavor, setDescFlavor] = useState('');
  const [descColor, setDescColor] = useState('');
  const [descSize, setDescSize] = useState('');

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      message.error('Vui lòng chọn file hình ảnh (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      message.error('Ảnh tải lên tối đa 8MB.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleClearImage = (e) => {
    e.stopPropagation();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleResetAll = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setDescName('');
    setDescFlavor('');
    setDescColor('');
    setDescSize('');
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSearch = async () => {
    if (!selectedFile && !descName.trim() && !descFlavor && !descColor && !descSize) {
      message.warning('Vui lòng tải ảnh lên hoặc nhập ít nhất 1 thông tin mô tả bánh.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await aiApi.searchCakes({
        file: selectedFile,
        name: descName.trim(),
        flavor: descFlavor,
        color: descColor,
        size: descSize,
      });
      setResult(data);
    } catch (err) {
      message.error(
        err.response?.data?.detail ||
          'Máy chủ AI đang khởi động hoặc tạm bận, vui lòng thử lại sau ít giây nhé!'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5">
      {/* Header */}
      <div className="rounded-3xl border border-[#EAD8C7] bg-gradient-to-r from-[#FFF9F2] via-[#FCEEF1] to-[#F7E3D0] px-6 py-6">
        <span className="inline-flex items-center rounded-full bg-white/85 px-3 py-0.5 text-xs font-semibold text-[#C84357]">
          Tìm kiếm theo hình ảnh &amp; mô tả • LH Bakery
        </span>
        <h1 className="mt-2 font-serif text-2xl font-bold text-[#4A2C2A] sm:text-3xl">
          Tìm Bánh Thông Minh Bằng Hình Ảnh &amp; Mô Tả
        </h1>
        <p className="mt-1 text-sm text-[#7A5B50]">
          Bạn có thể tải ảnh lên, nhập mô tả (tên, hương vị, màu sắc, kích thước) hoặc kết hợp cả
          hai — kể cả khi thiếu thông tin, hệ thống vẫn sẽ đề xuất mẫu bánh phù hợp nhất.
        </p>
      </div>

      {/* KHUNG TÌM KIẾM GỘP CHUNG (ẢNH + MÔ TẢ CÙNG LÚC HOẶC 1 TRONG 2) */}
      <div className="mt-6 rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs sm:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Cột trái: Tải ảnh (Tùy chọn) */}
          <div className="lg:col-span-4">
            <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
              Ảnh mẫu bánh (tùy chọn)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              className="relative flex h-48 w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#DFC3AB] bg-[#FCF7F1] transition hover:border-[#C87D55]"
            >
              {previewUrl ? (
                <>
                  <img
                    src={previewUrl}
                    alt="Ảnh tìm kiếm"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleClearImage}
                    title="Xóa ảnh"
                    className="absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#4A2C2A]/80 text-white hover:bg-[#D9384D]"
                  >
                    <DeleteOutlined />
                  </button>
                </>
              ) : (
                <div className="px-4 text-center text-[#7A5B50]">
                  <UploadOutlined className="text-2xl text-[#C87D55]" />
                  <div className="mt-2 text-xs font-semibold">
                    Nhấn để tải ảnh bánh lên
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9A7A6D]">
                    Có thể bỏ trống nếu chỉ mô tả
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Cột phải: Các ô mô tả (Tất cả đều tùy chọn) */}
          <div className="flex flex-col justify-between lg:col-span-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                  Tên bánh / Chủ đề
                </label>
                <Input
                  size="large"
                  allowClear
                  value={descName}
                  onChange={(e) => setDescName(e.target.value)}
                  onPressEnter={handleSearch}
                  placeholder="VD: Bánh kem sinh nhật, bánh bắp, bánh quy..."
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                  Hương vị
                </label>
                <Select
                  size="large"
                  allowClear
                  placeholder="Chọn hương vị (không bắt buộc)"
                  value={descFlavor || undefined}
                  onChange={(v) => setDescFlavor(v || '')}
                  className="w-full"
                  options={FLAVOR_OPTIONS.map((f) => ({ value: f, label: f }))}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                  Màu sắc chủ đạo
                </label>
                <Select
                  size="large"
                  allowClear
                  placeholder="Chọn màu sắc (không bắt buộc)"
                  value={descColor || undefined}
                  onChange={(v) => setDescColor(v || '')}
                  className="w-full"
                  options={COLOR_OPTIONS.map((c) => ({ value: c, label: c }))}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#6E4D42]">
                  Kích thước
                </label>
                <Select
                  size="large"
                  allowClear
                  placeholder="Chọn kích thước (không bắt buộc)"
                  value={descSize || undefined}
                  onChange={(v) => setDescSize(v || '')}
                  className="w-full"
                  options={SIZE_OPTIONS.map((s) => ({ value: s, label: s }))}
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <Button size="large" onClick={handleResetAll} className="!rounded-full">
                Xóa bộ lọc
              </Button>
              <Button
                type="primary"
                size="large"
                loading={loading}
                icon={<SearchOutlined />}
                onClick={handleSearch}
                className="!rounded-full !px-8 !font-semibold"
              >
                Tìm &amp; Đề xuất bánh
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* KẾT QUẢ */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16">
          <Spin size="large" />
          <p className="mt-3 font-serif text-base text-[#7A5B50]">
            Đang phân tích hình ảnh, màu sắc và mô tả...
          </p>
        </div>
      )}

      {!loading && result && (
        <div className="mt-8 space-y-6">
          {!result.hasGoodMatch && result.googleFallback && (
            <Alert
              type="warning"
              showIcon
              className="!rounded-2xl !border-[#F0D5B8] !bg-[#FFF9F2]"
              message={
                <span className="font-serif text-base font-bold text-[#4A2C2A]">
                  LH Bakery hiện chưa có mẫu khớp hoàn toàn (độ chính xác cao nhất:{' '}
                  {result.bestMatchPercent}%)
                </span>
              }
              description={
                <div className="mt-2 space-y-2.5 text-xs text-[#6E4D42]">
                  <div>
                    Gợi ý tìm kiếm tham khảo:{' '}
                    <strong className="text-[#4A2C2A]">
                      {result.googleFallback.suggestedName}
                    </strong>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={result.googleFallback.googleImagesUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-semibold text-[#4A2C2A] shadow-2xs ring-1 ring-[#DFC3AB] hover:text-[#C87D55]"
                    >
                      <GoogleOutlined />
                      Xem ảnh mẫu trên Google
                    </a>
                    <a
                      href={result.googleFallback.googleSearchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-semibold text-[#4A2C2A] shadow-2xs ring-1 ring-[#DFC3AB] hover:text-[#C87D55]"
                    >
                      <SearchOutlined />
                      Tìm thêm trên Google
                    </a>
                    <button
                      type="button"
                      onClick={onGoCustomCake}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#C84357] px-4 py-1.5 font-semibold text-white hover:bg-[#AD3245]"
                    >
                      <HighlightOutlined />
                      Đặt làm mẫu này tại Thiết kế bánh
                    </button>
                  </div>
                </div>
              }
            />
          )}

          <div>
            <h2 className="mb-6 font-serif text-2xl font-bold text-[#4A2C2A]">
              {result.hasGoodMatch
                ? 'Các mẫu bánh đề xuất tại LH Bakery (tỉ lệ chính xác giảm dần)'
                : 'Một số mẫu bánh gần giống nhất tại LH Bakery'}
            </h2>

            {result.recommendations?.length > 0 ? (
              <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
                {result.recommendations.map((product) => (
                  <div key={product.id} className="flex flex-col items-center">
                    <Tag
                      color={product.matchPercent >= 65 ? 'green' : 'orange'}
                      style={{ borderRadius: 999, fontWeight: 700, marginBottom: 4 }}
                    >
                      Độ chính xác: {product.matchPercent}%
                    </Tag>
                    <CakeShapedCard
                      product={product}
                      onViewDetail={onSelectProduct}
                      onAddToCart={onQuickOrder}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <Empty description="Không tìm thấy mẫu bánh tương đồng trong kho." />
            )}
          </div>
        </div>
      )}
    </div>
  );
}