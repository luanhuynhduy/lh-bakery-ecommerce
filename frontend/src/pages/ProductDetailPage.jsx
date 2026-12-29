import { useEffect, useState, useCallback } from 'react';
import {
  Button,
  Input,
  InputNumber,
  Popconfirm,
  Rate,
  Spin,
  Tag,
  Empty,
  message,
} from 'antd';
import {
  ArrowLeftOutlined,
  ShoppingCartOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  GiftOutlined,
  CarOutlined,
  DeleteOutlined,
  UserOutlined,
  SendOutlined,
  HeartFilled,
  HeartOutlined,
  MessageOutlined,
} from '@ant-design/icons';
import { productApi } from '../api/productApi';
import { adminApi } from '../api/adminApi';
import CakeShapedCard from '../components/product/CakeShapedCard';

const { TextArea } = Input;

export default function ProductDetailPage({
  product,
  user,
  adminUser,
  onBack,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onQuickOrder,
}) {
  const isAdminViewer = Boolean(adminUser?.role === 'ADMIN');
  const activeAccount = user || adminUser;
  const effectiveSourceUrl = product?.sourceUrl || (product?.id ? `lh://product/${product.id}` : '');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [qty, setQty] = useState(1);

  // State Bình luận & Đánh giá
  const [reviewsData, setReviewsData] = useState({
    totalReviews: 0,
    averageRating: 0,
    reviews: [],
  });
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [ratingValue, setRatingValue] = useState(5);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [moderatedNotice, setModeratedNotice] = useState('');
  const [likingReviewId, setLikingReviewId] = useState(null);
  const [replyingReviewId, setReplyingReviewId] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [submittingReplyId, setSubmittingReplyId] = useState(null);
  const [approvingReviewId, setApprovingReviewId] = useState(null);

  const loadReviews = useCallback(async (sourceUrl) => {
    if (!sourceUrl) {
      setReviewsData({ totalReviews: 0, averageRating: 0, reviews: [] });
      setReviewsLoading(false);
      return;
    }
    setReviewsLoading(true);
    try {
      const { data } = await productApi.getReviews(sourceUrl, {
        _useAdminToken: Boolean(adminUser?.role === 'ADMIN'),
      });
      setReviewsData({
        totalReviews: data.totalReviews || 0,
        averageRating: data.averageRating || 0,
        reviews: data.reviews || [],
      });
    } catch (_) {
      setReviewsData({ totalReviews: 0, averageRating: 0, reviews: [] });
    } finally {
      setReviewsLoading(false);
    }
  }, [adminUser?.role]);

  useEffect(() => {
    if (!product) return;

    setActiveImage(product.image || '');
    setQty(1);
    setSelectedVariant('');
    setDetail(null);
    setRatingValue(5);
    setCommentText('');
    setModeratedNotice('');
    setReplyingReviewId(null);
    setReplyDraft('');

    const shouldScrollToReviews =
      typeof window !== 'undefined' && sessionStorage.getItem('lh_scroll_to_reviews') === '1';
    if (!shouldScrollToReviews) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      sessionStorage.removeItem('lh_scroll_to_reviews');
      setTimeout(() => {
        document.getElementById('product-reviews-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 350);
    }

    if (!effectiveSourceUrl) {
      setLoading(false);
      setReviewsLoading(false);
      return;
    }

    setLoading(true);
    productApi
      .getProductDetail(effectiveSourceUrl, product.category || 'all')
      .then((res) => {
        const d = res.data.product;
        setDetail(d);
        if (d.images?.length) setActiveImage(d.images[0]);
        if (d.variants?.length) setSelectedVariant(d.variants[0]);
      })
      .catch(() => {
        setDetail({
          ...product,
          description:
            'Cốt bánh bông lan mềm ẩm kết hợp lớp kem tươi béo nhẹ, làm mới mỗi ngày theo tiêu chuẩn chất lượng của LH Bakery.',
          images: [product.image],
          variants: [],
          relatedProducts: [],
        });
      })
      .finally(() => setLoading(false));

    loadReviews(effectiveSourceUrl);
  }, [product, effectiveSourceUrl, loadReviews]);

  if (!product) return null;

  const images = detail?.images?.length ? detail.images : [product.image];
  const stock =
    typeof detail?.stock === 'number'
      ? detail.stock
      : typeof product.stock === 'number'
        ? product.stock
        : 0;
  const isOutOfStock = stock <= 0;

  const displayName = detail?.name || product.name;
  const displayPriceText = detail?.priceText || product.priceText;
  const displayPriceNumber = detail?.priceNumber || product.priceNumber;
  const displayOriginalPrice = detail?.originalPriceText || product.originalPriceText;
  const isSale = Boolean(detail?.isSale ?? product.isSale);
  const badge = detail?.badge || product.badge;
  const relatedProducts = detail?.relatedProducts || [];

  const buildCartPayload = () => ({
    ...product,
    name: selectedVariant ? `${displayName} (${selectedVariant})` : displayName,
    priceText: displayPriceText,
    priceNumber: displayPriceNumber,
    image: images[0] || product.image,
    stock,
    isOutOfStock,
  });

  const handleAddToCartClick = () => {
    if (isOutOfStock) return;
    onAddToCart(buildCartPayload(), Math.min(qty, stock));
  };

  const handleBuyNowClick = () => {
    if (isOutOfStock) return;
    if (onBuyNow) {
      onBuyNow(buildCartPayload(), Math.min(qty, stock));
    } else {
      onAddToCart(buildCartPayload(), Math.min(qty, stock));
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!activeAccount) {
      message.warning('Vui lòng đăng nhập tài khoản để gửi bình luận.');
      return;
    }
    if (!commentText.trim()) {
      message.warning('Vui lòng nhập nội dung bình luận trước khi gửi.');
      return;
    }

    setSubmittingComment(true);
    try {
      const useAdminForSubmit = !user && Boolean(adminUser?.role === 'ADMIN');
      const { data } = await productApi.createReview(
        {
          productUrl: effectiveSourceUrl,
          productName: displayName,
          rating: ratingValue,
          content: commentText.trim(),
        },
        { _useAdminToken: useAdminForSubmit }
      );
      if (data.moderated || data.status === 'PENDING_REVIEW') {
        const noticeText =
          data.message ||
          'Bình luận của bạn đang được shop duyệt vì có hành vi vi phạm tiêu chuẩn cộng đồng.';
        setModeratedNotice(noticeText);
        message.warning({
          content: noticeText,
          duration: 6,
        });
      } else {
        setModeratedNotice('');
        message.success(data.message || 'Đã gửi bình luận thành công!');
      }
      setCommentText('');
      setRatingValue(5);
      await loadReviews(product.sourceUrl);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi bình luận lúc này.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      if (isAdminViewer) {
        await adminApi.deleteModerationReview(reviewId);
      } else {
        await productApi.deleteReview(reviewId);
      }
      message.success('Đã xóa bình luận.');
      await loadReviews(effectiveSourceUrl);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xóa bình luận.');
    }
  };

  const handleToggleAdminLike = async (rev) => {
    setLikingReviewId(rev.id);
    try {
      const { data } = await adminApi.toggleReviewLike(rev.id, !rev.adminLiked);
      const nextLiked = Boolean(data.adminLiked);
      setReviewsData((prev) => ({
        ...prev,
        reviews: prev.reviews.map((r) => (r.id === rev.id ? { ...r, adminLiked: nextLiked } : r)),
      }));
      message.success(data.message || (nextLiked ? 'Đã thả tim bình luận.' : 'Đã bỏ thả tim.'));
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể thả tim bình luận.');
    } finally {
      setLikingReviewId(null);
    }
  };

  const handleSubmitAdminReply = async (reviewId) => {
    const cleanReply = replyDraft.trim();
    if (!cleanReply) {
      message.warning('Vui lòng nhập nội dung phản hồi trước khi gửi.');
      return;
    }
    setSubmittingReplyId(reviewId);
    try {
      const { data } = await adminApi.replyToReview(reviewId, cleanReply);
      setReviewsData((prev) => ({
        ...prev,
        reviews: prev.reviews.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                adminReply: data.adminReply || cleanReply,
                adminRepliedAt: data.adminRepliedAt || new Date().toISOString(),
              }
            : r
        ),
      }));
      setReplyingReviewId(null);
      setReplyDraft('');
      message.success(data.message || 'Đã gửi phản hồi.');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi phản hồi.');
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const handleDeleteAdminReply = async (reviewId) => {
    setSubmittingReplyId(reviewId);
    try {
      await adminApi.deleteReviewReply(reviewId);
      setReviewsData((prev) => ({
        ...prev,
        reviews: prev.reviews.map((r) =>
          r.id === reviewId ? { ...r, adminReply: null, adminRepliedAt: null } : r
        ),
      }));
      if (replyingReviewId === reviewId) {
        setReplyingReviewId(null);
        setReplyDraft('');
      }
      message.success('Đã xóa phản hồi.');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xóa phản hồi.');
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const handleApprovePendingReview = async (reviewId) => {
    setApprovingReviewId(reviewId);
    try {
      const { data } = await adminApi.approveReview(reviewId);
      message.success(data.message || 'Đã duyệt hiển thị bình luận.');
      await loadReviews(product.sourceUrl);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể duyệt bình luận.');
    } finally {
      setApprovingReviewId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-8">
      {/* Thanh quay lại & Breadcrumb */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex cursor-pointer items-center gap-2 rounded-full border border-[#DFC7B2] bg-white px-4 py-2 text-xs font-semibold text-[#5C3D35] shadow-2xs transition hover:border-[#C87D55] hover:bg-[#C87D55] hover:text-white sm:text-sm"
        >
          <ArrowLeftOutlined />
          Quay lại
        </button>

        <div className="text-xs text-[#8C6B5E]">
          <span>LH Bakery</span>
          <span className="mx-2">/</span>
          <span>{product.categoryLabel || 'Sản phẩm'}</span>
          <span className="mx-2">/</span>
          <span className="font-semibold text-[#4A2C2A]">{displayName}</span>
        </div>
      </div>

      {/* KHỐI 1: THÔNG TIN CHI TIẾT BÁNH KEM */}
      <section className="overflow-hidden rounded-[32px] border border-[#EAD8C7] bg-white/95 shadow-[0_20px_50px_rgba(74,44,42,0.08)]">
        {/* Viền kem dâu chảy mảnh trên đầu trang chi tiết */}
        <div className="relative h-8 w-full bg-[#FDECEF]">
          <svg
            viewBox="0 0 1200 32"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 h-full w-full"
          >
            <path
              d="M0,0 L1200,0 L1200,14 Q1150,30 1100,14 Q1050,4 1000,18 Q950,30 900,14 Q850,4 800,18 Q750,30 700,14 Q650,4 600,18 Q550,30 500,14 Q450,4 400,18 Q350,30 300,14 Q250,4 200,18 Q150,30 100,14 Q50,4 0,16 Z"
              fill="#F7C7D0"
            />
          </svg>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <Spin size="large" />
            <p className="mt-4 font-serif text-base text-[#7A5B50]">
              Đang tải thông tin chi tiết chiếc bánh...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 p-6 sm:p-10 lg:grid-cols-12">
            {/* Cột trái: Ảnh lớn + Gallery */}
            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-[28px] border-2 border-[#EFE0D1] bg-[#FCF7F1]">
                <img
                  src={activeImage || product.image}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className={`h-[340px] w-full object-cover sm:h-[410px] ${
                    isOutOfStock ? 'grayscale-[40%] opacity-80' : ''
                  }`}
                />

                {badge && !isOutOfStock && (
                  <span className="absolute top-4 left-4 rounded-full bg-[#D9384D] px-3.5 py-1 text-xs font-bold tracking-wider text-white uppercase shadow-md">
                    {badge}
                  </span>
                )}

                {isOutOfStock && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#4A2C2A]/35 backdrop-blur-[1px]">
                    <span className="rounded-full border border-white/70 bg-[#4A2C2A]/90 px-6 py-2 font-serif text-lg font-bold text-[#FFF7EE]">
                      Tạm hết bánh
                    </span>
                  </div>
                )}
              </div>

              {images.length > 1 && (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {images.map((imgUrl) => (
                    <button
                      key={imgUrl}
                      type="button"
                      onClick={() => setActiveImage(imgUrl)}
                      className={`h-16 w-16 cursor-pointer overflow-hidden rounded-2xl border-2 transition ${
                        activeImage === imgUrl
                          ? 'scale-105 border-[#C87D55] shadow-sm'
                          : 'border-[#EFE0D1] opacity-75 hover:opacity-100'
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

            {/* Cột phải: Tên, Giá, Tồn kho, Tùy chọn & Mô tả */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Tag
                    color="#FBE9EC"
                    style={{ color: '#C84357', border: 'none', borderRadius: 999, padding: '2px 12px', fontWeight: 600 }}
                  >
                    {product.categoryLabel || 'LH Bakery'}
                  </Tag>
                  {detail?.sku && (
                    <span className="text-xs text-[#9B7B6F]">Mã bánh: {detail.sku}</span>
                  )}
                </div>

                <h1 className="mt-3 font-serif text-3xl font-bold leading-snug text-[#4A2C2A] sm:text-4xl">
                  {displayName}
                </h1>

                {/* Điểm đánh giá nhanh */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs text-[#8C6B5E]">
                  <Rate
                    disabled
                    allowHalf
                    value={reviewsData.averageRating || 5}
                    style={{ fontSize: 15, color: '#E09F5A' }}
                  />
                  <span>
                    {reviewsData.totalReviews > 0
                      ? `${reviewsData.averageRating}/5 (${reviewsData.totalReviews} bình luận)`
                      : 'Chưa có bình luận — hãy là người đầu tiên đánh giá'}
                  </span>
                </div>

                {/* Giá & Tình trạng kho */}
                <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-[#F3E2D2] bg-[#FCF7F1] px-5 py-4">
                  <div className="flex items-baseline gap-3">
                    <span className="font-price text-4xl font-bold italic text-[#C53048]">
                      {displayPriceText}
                    </span>
                    {isSale && displayOriginalPrice && (
                      <span className="font-price text-xl text-[#9A7A6D] line-through">
                        {displayOriginalPrice}
                      </span>
                    )}
                  </div>

                  {isOutOfStock ? (
                    <Tag color="default" style={{ borderRadius: 999, fontWeight: 600, padding: '2px 12px' }}>
                      Hết bánh
                    </Tag>
                  ) : (
                    <Tag
                      color={stock <= 2 ? 'orange' : 'green'}
                      style={{ borderRadius: 999, fontWeight: 600, padding: '2px 12px' }}
                    >
                      {stock <= 2 ? `Chỉ còn ${stock} bánh tại tiệm` : `Còn ${stock} bánh tại tiệm`}
                    </Tag>
                  )}
                </div>

                {/* Biến thể / Kích thước (nếu có) */}
                {detail?.variants?.length > 0 && (
                  <div className="mt-5">
                    <div className="mb-2 text-xs font-semibold tracking-wide text-[#6E4D42] uppercase">
                      Chọn kích thước / Phiên bản:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detail.variants.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setSelectedVariant(v)}
                          className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                            selectedVariant === v
                              ? 'border-[#C87D55] bg-[#C87D55] text-white shadow-xs'
                              : 'border-[#E2CCB9] bg-white text-[#4A2C2A] hover:border-[#C87D55]'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mô tả chi tiết */}
                <div className="mt-5">
                  <div className="mb-1.5 text-xs font-semibold tracking-wide text-[#6E4D42] uppercase">
                    Mô tả hương vị & Chi tiết:
                  </div>
                  <p className="text-sm leading-relaxed text-[#64493F]">
                    {detail?.description}
                  </p>
                </div>

                {/* 3 cam kết nhỏ */}
                <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="flex items-center gap-2 rounded-xl bg-[#FCF7F1] px-3 py-2 text-xs text-[#6B4D42]">
                    <CheckCircleOutlined className="text-[#C87D55]" />
                    Bánh tươi trong ngày
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-[#FCF7F1] px-3 py-2 text-xs text-[#6B4D42]">
                    <GiftOutlined className="text-[#D9384D]" />
                    Tặng nến & viết chữ
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-[#FCF7F1] px-3 py-2 text-xs text-[#6B4D42]">
                    <CarOutlined className="text-[#2F7A4D]" />
                    Giao lạnh tận nơi
                  </div>
                </div>
              </div>

              {/* Cụm chọn số lượng & Nút đặt mua */}
              <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-[#F0E3D6] pt-5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#6E4D42]">Số lượng:</span>
                  <InputNumber
                    min={1}
                    max={Math.max(1, stock)}
                    disabled={isOutOfStock}
                    value={isOutOfStock ? 0 : Math.min(qty, stock)}
                    onChange={(v) => setQty(v || 1)}
                    size="large"
                    style={{ width: 84 }}
                  />
                </div>

                <Button
                  size="large"
                  disabled={isOutOfStock}
                  icon={<ShoppingCartOutlined />}
                  onClick={handleAddToCartClick}
                  className="!h-12 !flex-1 !rounded-full !border-[#C87D55] !font-semibold !text-[#C87D55] hover:!bg-[#FCF2E8]"
                >
                  {isOutOfStock ? 'Tạm hết bánh' : 'Thêm vào giỏ bánh'}
                </Button>

                <Button
                  type="primary"
                  size="large"
                  disabled={isOutOfStock}
                  icon={<ThunderboltOutlined />}
                  onClick={handleBuyNowClick}
                  className="!h-12 !flex-1 !rounded-full !font-semibold !shadow-sm"
                >
                  {isOutOfStock ? 'Hết hàng' : 'Đặt bánh ngay'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* KHỐI 2: MỤC BÌNH LUẬN & ĐÁNH GIÁ KHÁCH HÀNG (LƯU POSTGRESQL) */}
      <section
        id="product-reviews-section"
        className="mt-10 rounded-[32px] border border-[#EAD8C7] bg-white/95 p-6 shadow-[0_14px_36px_rgba(74,44,42,0.06)] sm:p-9"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE1D3] pb-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#4A2C2A]">
              Bình Luận &amp; Đánh Giá ({reviewsData.totalReviews})
            </h2>
            <p className="text-xs text-[#8C6B5E]">
              Chia sẻ cảm nhận về hương vị để LH Bakery lắng nghe và hoàn thiện mỗi ngày
            </p>
          </div>

          {reviewsData.averageRating > 0 && (
            <div className="flex items-center gap-3 rounded-2xl bg-[#FCF7F1] px-4 py-2">
              <span className="font-price text-3xl font-bold italic text-[#C53048]">
                {reviewsData.averageRating}
              </span>
              <div className="text-xs">
                <Rate
                  disabled
                  allowHalf
                  value={reviewsData.averageRating}
                  style={{ fontSize: 13, color: '#E09F5A' }}
                />
                <div className="text-[#8C6B5E]">trên 5.0 sao</div>
              </div>
            </div>
          )}
        </div>

        {/* Form viết bình luận mới */}
        <form
          onSubmit={handleSubmitReview}
          className="mt-6 rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1]/80 p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {activeAccount?.avatarUrl ? (
                <img
                  src={activeAccount.avatarUrl}
                  alt={activeAccount.fullName}
                  className="h-9 w-9 rounded-full border border-[#DFC7B2] object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFE0D2] text-[#6E4D42]">
                  <UserOutlined />
                </span>
              )}
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#4A2C2A]">
                  <span>{activeAccount?.fullName || 'Khách hàng'}</span>
                  {isAdminViewer && (
                    <span className="rounded-full bg-[#4A2C2A] px-2 py-0.5 text-[10px] font-medium text-[#FFF7EE]">
                      Quản trị viên
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#8C6B5E]">
                  {isAdminViewer
                    ? 'Có thể đăng bình luận mới hoặc thả tim, trả lời trực tiếp bên dưới'
                    : 'Đánh giá chiếc bánh này'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#6E4D42]">Mức độ hài lòng:</span>
              <Rate
                value={ratingValue}
                onChange={(val) => setRatingValue(val || 5)}
                style={{ color: '#E09F5A' }}
              />
            </div>
          </div>

          <TextArea
            rows={3}
            maxLength={500}
            showCount
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Nhập cảm nhận của bạn về độ mềm cốt bánh, vị kem, cách trang trí..."
            className="!rounded-2xl !border-[#E4CEBA] !bg-white"
          />

          <div className="mt-4 flex justify-end">
            <Button
              type="primary"
              htmlType="submit"
              loading={submittingComment}
              icon={<SendOutlined />}
              className="!h-10 !rounded-full !px-6 !font-semibold"
            >
              Gửi bình luận
            </Button>
          </div>
        </form>

        {moderatedNotice && (
          <div className="mt-4 rounded-2xl border border-[#F5B7B1] bg-[#FDEDEC] px-4 py-3 text-xs font-semibold text-[#922B21]">
            {moderatedNotice}
          </div>
        )}

        {/* Danh sách bình luận */}
        <div className="mt-6">
          {reviewsLoading ? (
            <div className="py-10 text-center">
              <Spin />
            </div>
          ) : reviewsData.reviews.length === 0 ? (
            <div className="py-8">
              <Empty description="Chưa có bình luận nào cho chiếc bánh này. Hãy để lại đánh giá đầu tiên nhé!" />
            </div>
          ) : (
            <div className="space-y-4">
              {reviewsData.reviews.map((rev) => {
                const canDelete = Boolean(isAdminViewer || (user && user.id === rev.user?.id));
                const isPendingReview = rev.status === 'PENDING_REVIEW';
                const isReplyingHere = replyingReviewId === rev.id;
                return (
                  <div
                    key={rev.id}
                    className={
                      isPendingReview
                        ? 'rounded-2xl border border-dashed border-[#DDD6CE] bg-[#F2EFEA]/85 p-4 opacity-75 transition hover:opacity-95'
                        : 'rounded-2xl border border-[#F0E3D6] bg-[#FFFDF9] p-4 transition hover:border-[#DFC3AB]'
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {rev.user?.avatarUrl ? (
                          <img
                            src={rev.user.avatarUrl}
                            alt={rev.user.fullName}
                            className={`h-10 w-10 rounded-full object-cover ${isPendingReview ? 'grayscale opacity-75' : ''}`}
                          />
                        ) : (
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ${
                              isPendingReview
                                ? 'bg-[#E5DFD8] text-[#8A7D75]'
                                : 'bg-[#F5E4D5] text-[#7D4B2A]'
                            }`}
                          >
                            {(rev.user?.fullName || 'K').charAt(0).toUpperCase()}
                          </span>
                        )}

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-sm font-bold ${
                                isPendingReview ? 'text-[#7C7069]' : 'text-[#4A2C2A]'
                              }`}
                            >
                              {rev.user?.fullName || 'Khách hàng'}
                            </span>
                            {rev.user?.role === 'ADMIN' && (
                              <span className="rounded-full bg-[#4A2C2A] px-2 py-0.5 text-[10px] font-medium text-[#FFF7EE]">
                                Quản trị viên
                              </span>
                            )}
                            {isPendingReview && (
                              <Tag
                                className="!m-0 !rounded-full !border-[#D7CFC7] !bg-[#E9E4DE] !text-[10px] !text-[#7D716A]"
                                title={rev.moderationReason || 'Vi phạm tiêu chuẩn cộng đồng'}
                              >
                                Đang chờ shop duyệt
                              </Tag>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Rate
                              disabled
                              value={rev.rating}
                              style={{
                                fontSize: 12,
                                color: isPendingReview ? '#CBBDB2' : '#E09F5A',
                              }}
                            />
                            <span
                              className={`text-[11px] ${
                                isPendingReview ? 'text-[#9B9088]' : 'text-[#9A7A6D]'
                              }`}
                            >
                              {new Date(rev.createdAt).toLocaleString('vi-VN')}
                            </span>
                            {rev.adminLiked && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#FADBD8] bg-[#FFF2F2] px-2 py-0.5 text-[10px] font-semibold text-[#D9384D]">
                                <HeartFilled /> Shop đã thả tim
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {canDelete && (
                        <Popconfirm
                          title="Xóa bình luận này?"
                          okText="Xóa"
                          cancelText="Hủy"
                          onConfirm={() => handleDeleteReview(rev.id)}
                        >
                          <button
                            type="button"
                            className="cursor-pointer rounded-full p-1.5 text-[#9A7A6D] transition hover:bg-[#FDECEF] hover:text-[#D9384D]"
                            title="Xóa bình luận"
                          >
                            <DeleteOutlined />
                          </button>
                        </Popconfirm>
                      )}
                    </div>

                    <p
                      className={`mt-3 pl-13 text-sm leading-relaxed ${
                        isPendingReview ? 'italic text-[#7D716A]' : 'text-[#5A3F36]'
                      }`}
                    >
                      {rev.content}
                    </p>

                    {isAdminViewer && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-13">
                        <Button
                          size="small"
                          loading={likingReviewId === rev.id}
                          icon={rev.adminLiked ? <HeartFilled /> : <HeartOutlined />}
                          onClick={() => handleToggleAdminLike(rev)}
                          className={`!rounded-full !text-xs ${
                            rev.adminLiked
                              ? '!border-[#F5B7B1] !bg-[#FFF2F2] !text-[#D9384D]'
                              : '!border-[#E4CEBA] !text-[#6E4D42]'
                          }`}
                        >
                          {rev.adminLiked ? 'Đã thả tim' : 'Thả tim'}
                        </Button>

                        <Button
                          size="small"
                          icon={<MessageOutlined />}
                          onClick={() => {
                            if (isReplyingHere) {
                              setReplyingReviewId(null);
                              setReplyDraft('');
                            } else {
                              setReplyingReviewId(rev.id);
                              setReplyDraft(rev.adminReply || '');
                            }
                          }}
                          className="!rounded-full !border-[#E4CEBA] !text-xs !text-[#6E4D42]"
                        >
                          {rev.adminReply ? 'Sửa phản hồi' : 'Phản hồi'}
                        </Button>

                        {isPendingReview && (
                          <Button
                            size="small"
                            type="primary"
                            loading={approvingReviewId === rev.id}
                            icon={<CheckCircleOutlined />}
                            onClick={() => handleApprovePendingReview(rev.id)}
                            className="!rounded-full !text-xs"
                          >
                            Duyệt hiển thị
                          </Button>
                        )}
                      </div>
                    )}

                    {isAdminViewer && isReplyingHere && (
                      <div className="mt-3 ml-10 rounded-xl border border-[#E5D3C3] bg-[#FCF7F1] p-3">
                        <div className="mb-1.5 text-xs font-medium text-[#5C4A42]">
                          Phản hồi của cửa hàng cho {rev.user?.fullName || 'khách hàng'}
                        </div>
                        <TextArea
                          rows={2}
                          maxLength={500}
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          placeholder="Nhập nội dung phản hồi..."
                          className="!rounded-lg !border-[#E4CEBA] !bg-white !text-xs"
                        />
                        <div className="mt-2 flex justify-end gap-2">
                          <Button
                            size="small"
                            onClick={() => {
                              setReplyingReviewId(null);
                              setReplyDraft('');
                            }}
                          >
                            Hủy
                          </Button>
                          <Button
                            size="small"
                            type="primary"
                            loading={submittingReplyId === rev.id}
                            icon={<SendOutlined />}
                            onClick={() => handleSubmitAdminReply(rev.id)}
                          >
                            Gửi phản hồi
                          </Button>
                        </div>
                      </div>
                    )}

                    {rev.adminReply && !isReplyingHere && (
                      <div className="mt-3 ml-10 rounded-xl border border-[#EFE1D3] bg-[#FCF7F1] px-3.5 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[#4A2C2A] px-2 py-0.5 text-[10px] font-bold text-[#FFF7EE]">
                              LH Bakery
                            </span>
                            <span className="font-semibold text-[#6E4D42]">Phản hồi từ tiệm</span>
                            {rev.adminRepliedAt && (
                              <span className="text-[11px] text-[#9A7A6D]">
                                {new Date(rev.adminRepliedAt).toLocaleString('vi-VN')}
                              </span>
                            )}
                          </div>

                          {isAdminViewer && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingReviewId(rev.id);
                                  setReplyDraft(rev.adminReply || '');
                                }}
                                className="cursor-pointer text-[11px] text-[#8F4A24] hover:underline"
                              >
                                Sửa
                              </button>
                              <Popconfirm
                                title="Xóa phản hồi này?"
                                okText="Xóa"
                                cancelText="Hủy"
                                onConfirm={() => handleDeleteAdminReply(rev.id)}
                              >
                                <button
                                  type="button"
                                  className="cursor-pointer text-[11px] text-[#B02A37] hover:underline"
                                >
                                  Xóa
                                </button>
                              </Popconfirm>
                            </div>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm text-[#4A2C2A]">{rev.adminReply}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* KHỐI 3: CÁC SẢN PHẨM LIÊN QUAN */}
      {relatedProducts.length > 0 && (
        <section className="mt-12">
          <div className="mb-8 border-b border-[#EFE1D3] pb-4">
            <span className="text-xs font-semibold tracking-widest text-[#C87D55] uppercase">
              Gợi ý dành riêng cho bạn
            </span>
            <h2 className="mt-1 font-serif text-2xl font-bold text-[#4A2C2A] sm:text-3xl">
              Các Sản Phẩm Liên Quan
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.slice(0, 4).map((item) => (
              <CakeShapedCard
                key={item.id}
                product={item}
                onViewDetail={(p) => onSelectProduct(p)}
                onAddToCart={(p) => (onQuickOrder ? onQuickOrder(p) : onAddToCart(p, 1))}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}