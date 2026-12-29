import { useEffect, useState, useCallback } from 'react';
import {
  Table,
  Button,
  Input,
  InputNumber,
  Modal,
  Form,
  Select,
  Tag,
  Badge,
  Popconfirm,
  message,
  Upload,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ArrowLeftOutlined,
  ReloadOutlined,
  BellOutlined,
  AppstoreOutlined,
  UploadOutlined,
  CarOutlined,
  DollarOutlined,
  BankOutlined,
  LogoutOutlined,
  CommentOutlined,
  EyeOutlined,
  MessageOutlined,
  HeartOutlined,
  HeartFilled,
  SendOutlined,
  GiftOutlined,
  PictureOutlined,
} from '@ant-design/icons';
import { adminApi } from '../api/adminApi';
import RevenueCharts from '../components/admin/RevenueCharts';
import VoucherConfigPanel from '../components/admin/VoucherConfigPanel';
import BannerConfigPanel from '../components/admin/BannerConfigPanel';

const CATEGORY_OPTIONS = [
  { value: 'banh-kem', label: 'Bánh Kem' },
  { value: 'new-collection', label: 'Bộ sưu tập mới' },
  { value: 'banh-bap', label: 'Bánh Bắp' },
  { value: 'cheese-cake', label: 'Cheese Cake' },
  { value: 'rau-cau', label: 'Rau Câu' },
  { value: 'tea-break', label: 'Tea Break' },
  { value: 'banh-nuong', label: 'Bánh Nướng' },
  { value: 'banh-cuoi', label: 'Bánh Cưới' },
  { value: 'gateaux', label: 'Gateaux' },
];

const renderCustomStatus = (status) => {
  if (status === 'PENDING' || status === 'WAITING_SHOP_CONFIRM') {
    return <Tag color="orange">Chờ shop báo giá</Tag>;
  }
  if (status === 'QUOTED') {
    return <Tag color="blue">Đã báo giá • Chờ khách đồng ý</Tag>;
  }
  if (status === 'CONFIRMED') {
    return <Tag color="green">Đã duyệt (Khách đã đồng ý)</Tag>;
  }
  return <Tag color="red">Đã hủy / Từ chối</Tag>;
};

const renderOrderStatusTag = (status) => {
  const map = {
    PENDING_PAYMENT: { color: 'orange', label: 'Chờ duyệt chuyển khoản' },
    WAITING_SHOP_CONFIRM: { color: 'purple', label: 'Chờ shop xác nhận' },
    PENDING: { color: 'gold', label: 'Đơn mới (Chờ xử lý)' },
    CONFIRMED: { color: 'cyan', label: 'Đã xác nhận' },
    PREPARING: { color: 'blue', label: 'Đang chuẩn bị bánh' },
    SHIPPING: { color: 'processing', label: 'Đang giao hàng' },
    DELIVERED: { color: 'lime', label: 'Đã giao hàng' },
    COMPLETED: { color: 'green', label: 'Hoàn tất' },
    CANCELLED: { color: 'red', label: 'Đã hủy' },
  };
  const info = map[status] || { color: 'default', label: status };
  return <Tag color={info.color}>{info.label}</Tag>;
};

export default function AdminPage({ user, onBackToShop, onLogout, onViewProduct }) {
  const currentUser = user?.role
    ? user
    : (() => {
        try {
          return JSON.parse(sessionStorage.getItem('admin_user') || 'null');
        } catch {
          return null;
        }
      })();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [searchProduct, setSearchProduct] = useState('');

  const [directCustom, setDirectCustom] = useState([]);
  const [cartCustom, setCartCustom] = useState([]);
  const [loadingCustom, setLoadingCustom] = useState(false);

  // Đơn hàng & Doanh thu
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const [revenueStats, setRevenueStats] = useState({
    totalRevenue: 0,
    todayRevenue: 0,
    monthRevenue: 0,
    bankRevenue: 0,
    codRevenue: 0,
    totalPaidOrders: 0,
    dailySeries: [],
    areaStats: [],
    topProducts: [],
    orders: [],
  });
  const [loadingRevenue, setLoadingRevenue] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [loadingForecast, setLoadingForecast] = useState(false);

  // Comment Khách Hàng: Comment Chưa Trả Lời & Comment Cần Duyệt
  const [pendingReviews, setPendingReviews] = useState([]);
  const [latestReviews, setLatestReviews] = useState([]);
  const [commentTab, setCommentTab] = useState('unreplied'); // 'unreplied' | 'pending'
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewActionId, setReviewActionId] = useState(null);
  const [likingReviewId, setLikingReviewId] = useState(null);
  const [replyingReviewId, setReplyingReviewId] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  // Modal Thêm / Sửa sản phẩm
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [imagePreview, setImagePreview] = useState('');
  const [productForm] = Form.useForm();

  // Modal Báo giá / Từ chối bánh Custom
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('QUOTE');
  const [reviewFinalPrice, setReviewFinalPrice] = useState(0);
  const [reviewNote, setReviewNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  // Modal Hủy đơn hàng kèm lý do
  const [cancelOrderTarget, setCancelOrderTarget] = useState(null);
  const [adminCancelReason, setAdminCancelReason] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const { data } = await adminApi.getProducts();
      setProducts(data.products || []);
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách bánh.');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const loadCustomOrders = useCallback(async (silent = false) => {
    if (!silent) setLoadingCustom(true);
    try {
      const { data } = await adminApi.getCustomOrders();
      setDirectCustom(data.directCustomOrders || []);
      setCartCustom(data.cartCustomOrders || []);
    } catch (_) {
      if (!silent) message.error('Không thể tải đơn bánh custom.');
    } finally {
      if (!silent) setLoadingCustom(false);
    }
  }, []);

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoadingOrders(true);
    try {
      const { data } = await adminApi.getOrders();
      setOrders(data.orders || []);
    } catch (_) {
      if (!silent) message.error('Không thể tải danh sách đơn hàng.');
    } finally {
      if (!silent) setLoadingOrders(false);
    }
  }, []);

  const loadRevenue = useCallback(async (silent = false) => {
    if (!silent) setLoadingRevenue(true);
    try {
      const { data } = await adminApi.getRevenueStats();
      setRevenueStats(data);
    } catch (_) {
      if (!silent) message.error('Không thể tải thống kê doanh thu.');
    } finally {
      if (!silent) setLoadingRevenue(false);
    }
  }, []);

  const handleCalculateForecast = async () => {
    setLoadingForecast(true);
    try {
      const { data } = await adminApi.getRevenueForecast();
      setForecastData(data.forecast || null);
      message.success('Đã hoàn tất tính toán dự đoán xu hướng tháng tới!');
    } catch (err) {
      message.error(
        err.response?.data?.message || 'Không thể tính toán dự đoán xu hướng lúc này.'
      );
    } finally {
      setLoadingForecast(false);
    }
  };

  const loadModerationReviews = useCallback(async (showToast = false) => {
    setLoadingReviews(true);
    try {
      const { data } = await adminApi.getModerationReviews();
      setPendingReviews(data.pendingReviews || []);
      setLatestReviews(data.latestReviews || data.approvedReviews || []);
      if (showToast) message.success('Đã cập nhật danh sách bình luận mới nhất!');
    } catch (_) {
      message.error('Không thể tải danh sách bình luận cần duyệt.');
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  const refreshAll = useCallback(() => {
    loadProducts();
    loadCustomOrders(false);
    loadOrders(false);
    loadRevenue(false);
    loadModerationReviews(false);
  }, [loadProducts, loadCustomOrders, loadOrders, loadRevenue, loadModerationReviews]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    refreshAll();
    // Không tự động reload danh sách bình luận khi đang xem để tránh giật giao diện; chỉ reload ngầm đơn hàng/doanh thu
    const timer = setInterval(() => {
      loadCustomOrders(true);
      loadOrders(true);
      loadRevenue(true);
    }, 20000);
    return () => clearInterval(timer);
  }, [isAdmin, refreshAll, loadCustomOrders, loadOrders, loadRevenue]);

  const handleJumpToReviewProduct = (rev) => {
    if (!onViewProduct) return;
    const matched =
      products.find((p) => p.sourceUrl && p.sourceUrl === rev.productUrl) ||
      products.find((p) => p.name && p.name === rev.productName);
    onViewProduct(
      matched || {
        id: `rev-${rev.id}`,
        name: rev.productName || 'Bánh kem LH Bakery',
        sourceUrl: rev.productUrl,
        category: 'all',
        categoryLabel: 'LH Bakery',
        priceNumber: 0,
        priceText: 'Liên hệ',
        stock: 5,
        image: '',
      }
    );
  };

  const handleApproveReview = async (id) => {
    setReviewActionId(id);
    try {
      const { data } = await adminApi.approveReview(id);
      message.success(data.message || 'Đã duyệt hiển thị bình luận!');
      await loadModerationReviews();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể duyệt bình luận.');
    } finally {
      setReviewActionId(null);
    }
  };

  const updateReviewInLists = (reviewId, patch) => {
    const applyPatch = (list) => list.map((r) => (r.id === reviewId ? { ...r, ...patch } : r));
    setPendingReviews(applyPatch);
    setLatestReviews(applyPatch);
  };

  const handleToggleReviewLike = async (rev) => {
    setLikingReviewId(rev.id);
    try {
      const { data } = await adminApi.toggleReviewLike(rev.id, !rev.adminLiked);
      updateReviewInLists(rev.id, { adminLiked: Boolean(data.adminLiked) });
      message.success(data.message || (data.adminLiked ? 'Đã thả tim bình luận!' : 'Đã bỏ thả tim.'));
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể thả tim bình luận.');
    } finally {
      setLikingReviewId(null);
    }
  };

  const handleSubmitReviewReply = async (reviewId) => {
    const cleanReply = replyDraft.trim();
    if (!cleanReply) {
      message.warning('Vui lòng nhập nội dung phản hồi trước khi gửi.');
      return;
    }
    setSubmittingReply(true);
    try {
      const { data } = await adminApi.replyToReview(reviewId, cleanReply);
      updateReviewInLists(reviewId, {
        adminReply: data.adminReply || cleanReply,
        adminRepliedAt: data.adminRepliedAt || new Date().toISOString(),
      });
      setReplyingReviewId(null);
      setReplyDraft('');
      message.success(data.message || 'Đã gửi phản hồi!');
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi phản hồi.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleDeleteModerationReview = async (id) => {
    setReviewActionId(id);
    try {
      const { data } = await adminApi.deleteModerationReview(id);
      message.success(data.message || 'Đã xóa bình luận!');
      await loadModerationReviews();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xóa bình luận.');
    } finally {
      setReviewActionId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FCF7F1] px-4 text-center">
        <h1 className="font-serif text-2xl font-bold text-[#4A2C2A]">
          Khu vực dành riêng cho Quản trị viên LH Bakery
        </h1>
        <p className="mt-2 text-sm text-[#7A5B50]">
          Tài khoản hiện tại chưa được cấp quyền ADMIN.
        </p>
        <Button type="primary" onClick={onBackToShop} className="mt-4 !rounded-full">
          Quay lại cửa hàng
        </Button>
      </div>
    );
  }

  const handleLocalImageSelect = (file) => {
    if (!file.type.startsWith('image/')) {
      message.error('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WEBP).');
      return Upload.LIST_IGNORE;
    }
    if (file.size > 5 * 1024 * 1024) {
      message.error('Ảnh tối đa 5MB.');
      return Upload.LIST_IGNORE;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 800;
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
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        setImagePreview(compressed);
        productForm.setFieldValue('image', compressed);
      };
      img.onerror = () => {
        const fallbackBase64 = e.target.result;
        setImagePreview(fallbackBase64);
        productForm.setFieldValue('image', fallbackBase64);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    return false;
  };

  // Mở modal thêm/sửa bánh
  const openCreateModal = () => {
    setEditingProduct(null);
    productForm.resetFields();
    setImagePreview('');
    productForm.setFieldsValue({
      category: 'banh-kem',
      stock: 10,
      priceNumber: 250000,
      badge: 'NEW',
    });
    setProductModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditingProduct(record);
    setImagePreview(record.image || '');
    productForm.setFieldsValue({
      name: record.name,
      category: record.category || 'banh-kem',
      priceNumber: record.priceNumber || 0,
      stock: record.stock ?? 0,
      badge: record.badge || '',
      image: record.image || '',
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (values) => {
    setSavingProduct(true);
    const catLabel =
      CATEGORY_OPTIONS.find((c) => c.value === values.category)?.label || 'Bánh kem';
    try {
      if (editingProduct) {
        await adminApi.updateProduct(editingProduct.id, { ...values, categoryLabel: catLabel });
        message.success('Đã cập nhật sản phẩm và đồng bộ lên web chính!');
      } else {
        await adminApi.createProduct({ ...values, categoryLabel: catLabel });
        message.success('Đã thêm sản phẩm mới lên web chính!');
      }
      setProductModalOpen(false);
      loadProducts();
    } catch (err) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu sản phẩm.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickStockChange = async (record, newStock) => {
    try {
      await adminApi.updateStock(record.id, newStock, record);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === record.id ? { ...p, stock: newStock, isOutOfStock: newStock <= 0 } : p
        )
      );
      message.success(`Đã cập nhật "${record.name}" còn ${newStock} bánh.`);
    } catch (_) {
      message.error('Không thể cập nhật số lượng bánh.');
    }
  };

  const handleDeleteProduct = async (record) => {
    try {
      await adminApi.deleteProduct(record.id, record);
      setProducts((prev) => prev.filter((p) => p.id !== record.id));
      message.success('Đã xóa sản phẩm khỏi cửa hàng.');
    } catch (_) {
      message.error('Không thể xóa sản phẩm.');
    }
  };

  const openReviewModal = (item, sourceType, action) => {
    setReviewTarget({ ...item, sourceType });
    setReviewAction(action);
    setReviewFinalPrice(item.desiredPrice || item.totalPayNow || 300000);
    setReviewNote('');
  };

  const handleSubmitReview = async () => {
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      const { data } = await adminApi.reviewCustomOrder(reviewTarget.id, {
        sourceType: reviewTarget.sourceType,
        action: reviewAction,
        finalPrice: reviewAction === 'QUOTE' ? reviewFinalPrice : null,
        adminNote: reviewNote.trim(),
      });
      message.success(
        reviewAction === 'QUOTE'
          ? 'Đã gửi báo giá! Đang chờ khách hàng xác nhận đồng ý.'
          : data.message || 'Đã từ chối yêu cầu.'
      );
      setReviewTarget(null);
      loadCustomOrders();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể gửi phản hồi.');
    } finally {
      setSubmittingReview(false);
    }
  };

  // --- XỬ LÝ ĐƠN HÀNG & THANH TOÁN ---
  const handleConfirmBankTransfer = async (orderId) => {
    setActionLoadingId(orderId);
    try {
      const { data } = await adminApi.confirmBankTransfer(orderId);
      message.success(data.message);
      loadOrders();
      loadRevenue();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể xác nhận chuyển khoản.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUpdateShipping = async (orderId, nextStatus) => {
    setActionLoadingId(orderId);
    try {
      const { data } = await adminApi.updateOrderShipping(orderId, nextStatus);
      message.success(data.message);
      loadOrders();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể cập nhật trạng thái vận chuyển.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmAdminCancel = async () => {
    if (!cancelOrderTarget) return;
    const reason = adminCancelReason.trim();
    if (!reason) {
      message.warning('Vui lòng nhập lý do hủy đơn hàng.');
      return;
    }

    setCancellingOrder(true);
    try {
      const { data } = await adminApi.updateOrderShipping(
        cancelOrderTarget.id,
        'CANCELLED',
        reason
      );
      message.success(data.message);
      setCancelOrderTarget(null);
      setAdminCancelReason('');
      loadOrders();
      loadRevenue();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể hủy đơn hàng.');
    } finally {
      setCancellingOrder(false);
    }
  };

  const handleConfirmCodPayment = async (orderId, received) => {
    setActionLoadingId(orderId);
    try {
      const { data } = await adminApi.confirmCodPayment(orderId, received);
      message.success(data.message);
      loadOrders();
      loadRevenue();
    } catch (err) {
      message.error(err.response?.data?.message || 'Không thể đối soát thanh toán COD.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredProducts = products.filter((p) =>
    (p.name || '').toLowerCase().includes(searchProduct.trim().toLowerCase())
  );
  const outOfStockCount = products.filter((p) => (p.stock ?? 0) <= 0).length;
  const pendingCustomCount =
    directCustom.filter((c) => c.status === 'PENDING').length +
    cartCustom.filter((o) => o.status === 'WAITING_SHOP_CONFIRM' || o.status === 'PENDING').length;

  const ordersNeedingActionCount = orders.filter(
    (o) =>
      (o.paymentMethod === 'BANK_TRANSFER' &&
        o.paymentStatus === 'PENDING_VERIFY' &&
        o.status !== 'CANCELLED') ||
      (o.paymentMethod === 'COD' && o.status === 'DELIVERED' && o.paymentStatus !== 'PAID') ||
      o.status === 'PENDING'
  ).length;

  const pendingReviewOrders = orders.filter((o) =>
    ['PENDING_PAYMENT', 'WAITING_SHOP_CONFIRM', 'QUOTED', 'PENDING'].includes(o.status)
  );
  const approvedOrders = orders.filter((o) =>
    ['CONFIRMED', 'PREPARING', 'BAKING', 'SHIPPING', 'DELIVERED', 'COMPLETED'].includes(o.status)
  );
  const cancelledOrders = orders.filter((o) => o.status === 'CANCELLED');

  const renderOrderCard = (o) => {
    const isBank = o.paymentMethod === 'BANK_TRANSFER';
    const isCod = o.paymentMethod === 'COD';
    const needsBankVerify =
      isBank && o.paymentStatus === 'PENDING_VERIFY' && o.status !== 'CANCELLED';
    const needsCodVerify =
      isCod && o.status === 'DELIVERED' && o.paymentStatus !== 'PAID';
    const canShip =
      !['WAITING_SHOP_CONFIRM', 'QUOTED', 'DELIVERED', 'COMPLETED', 'CANCELLED'].includes(o.status) &&
      (!isBank || o.paymentStatus === 'PAID');
    const busy = actionLoadingId === o.id;

    return (
      <div
        key={o.id}
        className={`rounded-2xl border p-4 ${
          o.status === 'CANCELLED'
            ? 'border-[#F5C6CB] bg-[#FFF8F8]'
            : needsBankVerify
              ? 'border-[#F5B041] bg-[#FFFBF2]'
              : needsCodVerify
                ? 'border-[#5DADE2] bg-[#F4FAFF]'
                : 'border-[#EFE1D3] bg-[#FCF7F1]/50'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE1D3] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="font-serif text-base text-[#4A2C2A]">Đơn #{o.orderCode}</strong>
            <Tag color={isBank ? 'blue' : 'gold'}>{isBank ? 'Chuyển khoản' : 'COD'}</Tag>
            {renderOrderStatusTag(o.status)}
            {o.paymentStatus === 'PAID' && o.status !== 'CANCELLED' ? (
              <Tag color="green">
                {o.revenueRecorded ? 'Đã nhận tiền (+Doanh thu)' : 'Đã duyệt CK (Chờ khách nhận)'}
              </Tag>
            ) : (
              o.status !== 'CANCELLED' && <Tag color="default">Chưa thu tiền</Tag>
            )}
            {o.voucherCode && (
              <Tag color="magenta">
                Voucher {o.voucherCode} (-{Number(o.discountAmount || 0).toLocaleString('vi-VN')} ₫)
              </Tag>
            )}
          </div>
          <div className="font-sans text-lg font-extrabold tabular-nums text-[#C53048]">
            {Number(o.totalPayNow || 0).toLocaleString('vi-VN')} ₫
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-3 text-xs text-[#5C3D35] md:grid-cols-2">
          <div>
            <div>
              Khách: <strong>{o.recipientName}</strong> — {o.recipientPhone}
            </div>
            <div className="mt-0.5 text-[#7A5B50]">Địa chỉ: {o.deliveryAddress}</div>
            {o.deliveryNote && (
              <div className="mt-0.5 italic text-[#8C6B5E]">Ghi chú: {o.deliveryNote}</div>
            )}
            <div className="mt-1 text-[11px] text-[#9A7A6D]">
              Đặt lúc: {new Date(o.createdAt).toLocaleString('vi-VN')}
            </div>
            {o.status === 'CANCELLED' && (
              <div className="mt-1.5 rounded-lg bg-[#FFF0F0] px-2.5 py-1.5 text-xs text-[#A94442]">
                <strong>Lý do hủy:</strong> {o.cancelReason || 'Không có ghi chú'}
                {isBank && (
                  <div className="mt-0.5 font-semibold text-[#C87D55]">
                    Lưu ý: Đơn chuyển khoản — kiểm tra hoàn tiền cho khách (5–10 phút).
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white/80 p-2.5">
            {o.items?.map((it) => (
              <div key={it.id} className="flex justify-between gap-2 py-0.5 text-xs">
                <span className="truncate">
                  • {it.productName} × {it.quantity}
                </span>
                <strong className="shrink-0 tabular-nums">
                  {Number(it.unitPrice * it.quantity).toLocaleString('vi-VN')} ₫
                </strong>
              </div>
            ))}
          </div>
        </div>

        {o.status !== 'CANCELLED' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE1D3] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {needsBankVerify && (
                <Button
                  type="primary"
                  icon={<BankOutlined />}
                  loading={busy}
                  onClick={() => handleConfirmBankTransfer(o.id)}
                  className="!rounded-full !bg-[#2F7A4D] !font-semibold"
                >
                  Xác nhận đã nhận chuyển khoản
                </Button>
              )}

              {canShip && ['PENDING', 'CONFIRMED'].includes(o.status) && (
                <Button
                  size="small"
                  loading={busy}
                  onClick={() => handleUpdateShipping(o.id, 'PREPARING')}
                  className="!rounded-full"
                >
                  Đang chuẩn bị bánh
                </Button>
              )}

              {canShip && o.status !== 'SHIPPING' && (
                <Button
                  type="primary"
                  size="small"
                  icon={<CarOutlined />}
                  loading={busy}
                  onClick={() => handleUpdateShipping(o.id, 'SHIPPING')}
                  className="!rounded-full"
                >
                  Xác nhận gửi hàng
                </Button>
              )}

              {o.status === 'SHIPPING' && (
                <Button
                  type="primary"
                  size="small"
                  icon={<CheckCircleOutlined />}
                  loading={busy}
                  onClick={() => handleUpdateShipping(o.id, 'DELIVERED')}
                  className="!rounded-full !bg-[#2F7A4D]"
                >
                  Cập nhật: Đã giao hàng
                </Button>
              )}

              {isBank && o.paymentStatus === 'PAID' && o.status === 'DELIVERED' && (
                <Button
                  type="primary"
                  size="small"
                  icon={<CheckCircleOutlined />}
                  loading={busy}
                  onClick={() => handleUpdateShipping(o.id, 'COMPLETED')}
                  className="!rounded-full !bg-[#2F7A4D]"
                >
                  Hoàn tất đơn (+Doanh thu)
                </Button>
              )}

              {needsCodVerify && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#AED6F1] bg-white px-3 py-1.5">
                  <span className="text-xs font-semibold text-[#1B4F72]">Đối soát COD:</span>
                  <Button
                    type="primary"
                    size="small"
                    icon={<DollarOutlined />}
                    loading={busy}
                    onClick={() => handleConfirmCodPayment(o.id, true)}
                    className="!rounded-full !bg-[#2F7A4D]"
                  >
                    Đã nhận tiền (+Doanh thu)
                  </Button>
                  <Button
                    danger
                    size="small"
                    loading={busy}
                    onClick={() => handleConfirmCodPayment(o.id, false)}
                    className="!rounded-full"
                  >
                    Chưa nhận được tiền
                  </Button>
                </div>
              )}
            </div>

            {!['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(o.status) && (
              <Button
                size="small"
                danger
                onClick={() => {
                  setCancelOrderTarget(o);
                  setAdminCancelReason('');
                }}
                className="!rounded-full"
              >
                Hủy đơn
              </Button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderLatestReviewCard = (rev) => {
    const isReplying = replyingReviewId === rev.id;
    const isLiking = likingReviewId === rev.id;
    return (
      <div
        key={rev.id}
        className="rounded-2xl border border-[#E8DCD0] bg-white p-4 text-xs shadow-2xs transition hover:border-[#D4B9A2]"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm text-[#3F2722]">
                {rev.user?.fullName || 'Khách hàng'}
              </strong>
              <Tag color="gold" style={{ margin: 0 }}>
                {rev.rating || 5} ★
              </Tag>
              {!rev.isSimulated ? (
                <Tag color="green" style={{ margin: 0 }}>
                  Khách thật
                </Tag>
              ) : (
                <Tag color="purple" style={{ margin: 0 }}>
                  Giả lập
                </Tag>
              )}
              {rev.adminLiked && (
                <Tag color="red" icon={<HeartFilled />} style={{ margin: 0 }}>
                  Đã thả tim
                </Tag>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#8C6B5E]">
              <span>
                Bánh: <strong className="text-[#5C3D35]">{rev.productName}</strong>
              </span>
              <span>•</span>
              <span>{new Date(rev.createdAt).toLocaleString('vi-VN')}</span>
            </div>

            <p className="mt-2 rounded-xl border border-[#F0E4D8] bg-[#FCF7F1]/75 px-3 py-2 text-sm text-[#3F2722]">
              "{rev.content}"
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="small"
                loading={isLiking}
                icon={rev.adminLiked ? <HeartFilled /> : <HeartOutlined />}
                onClick={() => handleToggleReviewLike(rev)}
                className={
                  rev.adminLiked
                    ? '!rounded-full !border-[#FADBD8] !bg-[#FFF0F0] !font-semibold !text-[#D9384D]'
                    : '!rounded-full !font-semibold'
                }
              >
                {rev.adminLiked ? 'Đã tim' : 'Thả tim'}
              </Button>

              <Button
                size="small"
                icon={<MessageOutlined />}
                onClick={() => {
                  if (isReplying) {
                    setReplyingReviewId(null);
                    setReplyDraft('');
                  } else {
                    setReplyingReviewId(rev.id);
                    setReplyDraft(rev.adminReply || '');
                  }
                }}
                className="!rounded-full !font-semibold"
              >
                {rev.adminReply ? 'Sửa trả lời' : 'Trả lời'}
              </Button>
            </div>

            <div className="flex items-center gap-1.5">
              {onViewProduct && (
                <button
                  type="button"
                  onClick={() => handleJumpToReviewProduct(rev)}
                  className="flex cursor-pointer items-center gap-1 rounded-full border border-[#E2CFC0] bg-[#FAF4ED] px-2.5 py-1 text-[11px] font-semibold text-[#5C3D35] transition hover:border-[#C87D55] hover:text-[#C87D55]"
                  title="Mở trang chi tiết bánh ở tab mới"
                >
                  <EyeOutlined />
                  <span>Xem trang bánh</span>
                </button>
              )}

              <Popconfirm
                title="Xóa bình luận này?"
                okText="Xóa"
                cancelText="Hủy"
                onConfirm={() => handleDeleteModerationReview(rev.id)}
              >
                <button
                  type="button"
                  className="cursor-pointer rounded-full p-1.5 text-[#9A7A6D] hover:bg-[#FDECEF] hover:text-[#D9384D]"
                  title="Xóa bình luận"
                >
                  <DeleteOutlined />
                </button>
              </Popconfirm>
            </div>
          </div>
        </div>

        {rev.adminReply && !isReplying && (
          <div className="mt-2.5 rounded-xl border border-[#E4D3C3] bg-[#FAF4ED] px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#4A2C2A] px-2 py-0.5 text-[10px] font-bold text-[#FFF7EE]">
                LH Bakery đã phản hồi
              </span>
              {rev.adminRepliedAt && (
                <span className="text-[11px] text-[#8C6B5E]">
                  {new Date(rev.adminRepliedAt).toLocaleString('vi-VN')}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#4A2C2A]">{rev.adminReply}</p>
          </div>
        )}

        {isReplying && (
          <div className="mt-3 rounded-xl border border-[#DFC7B2] bg-[#FCF7F1] p-3">
            <Input.TextArea
              rows={2}
              maxLength={400}
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              placeholder="Nhập câu trả lời của LH Bakery gửi tới khách hàng..."
              className="!rounded-xl"
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button
                size="small"
                onClick={() => {
                  setReplyingReviewId(null);
                  setReplyDraft('');
                }}
                className="!rounded-full"
              >
                Hủy
              </Button>
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined />}
                loading={submittingReply}
                onClick={() => handleSubmitReviewReply(rev.id)}
                className="!rounded-full !font-semibold"
              >
                Gửi phản hồi
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const productColumns = [
    {
      title: 'Bánh',
      key: 'cake',
      render: (_, r) => (
        <div className="flex items-center gap-3">
          <img
            src={r.image}
            alt={r.name}
            referrerPolicy="no-referrer"
            className="h-12 w-12 shrink-0 rounded-xl object-cover"
          />
          <div>
            <div className="font-semibold text-[#4A2C2A]">{r.name}</div>
            <div className="text-xs text-[#8C6B5E]">{r.categoryLabel}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Giá Bán',
      dataIndex: 'priceText',
      width: 130,
      render: (t) => <span className="font-price text-base font-bold italic text-[#C53048]">{t}</span>,
    },
    {
      title: 'Số Lượng Còn Lại',
      key: 'stock',
      width: 170,
      render: (_, r) => (
        <div className="flex items-center gap-2">
          <InputNumber
            key={`${r.id}-${r.stock}`}
            min={0}
            max={999}
            defaultValue={r.stock ?? 0}
            onPressEnter={(e) => handleQuickStockChange(r, Number(e.target.value || 0))}
            onBlur={(e) => {
              const val = Number(e.target.value || 0);
              if (val !== (r.stock ?? 0)) handleQuickStockChange(r, val);
            }}
            size="small"
            style={{ width: 70 }}
          />
          <Tag color={(r.stock ?? 0) > 0 ? 'green' : 'red'} style={{ margin: 0, borderRadius: 999 }}>
            {(r.stock ?? 0) > 0 ? 'Còn hàng' : 'Hết hàng'}
          </Tag>
        </div>
      ),
    },
    {
      title: 'Thao Tác',
      key: 'actions',
      width: 120,
      render: (_, r) => (
        <div className="flex items-center gap-2">
          <Button size="small" icon={<EditOutlined />} onClick={() => openEditModal(r)} />
          <Popconfirm
            title="Xóa sản phẩm này khỏi web?"
            onConfirm={() => handleDeleteProduct(r)}
            okText="Xóa"
            cancelText="Hủy"
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </div>
      ),
    },
  ];

  const revenueColumns = [
    {
      title: 'Mã Đơn',
      dataIndex: 'orderCode',
      render: (code) => <strong className="text-[#4A2C2A]">#{code}</strong>,
    },
    {
      title: 'Khách Hàng',
      key: 'customer',
      render: (_, r) => (
        <div>
          <div className="font-medium text-[#4A2C2A]">{r.recipientName || r.user?.fullName}</div>
          <div className="text-xs text-[#8C6B5E]">{r.recipientPhone}</div>
        </div>
      ),
    },
    {
      title: 'Phương Thức',
      dataIndex: 'paymentMethod',
      render: (m) => (
        <Tag color={m === 'BANK_TRANSFER' ? 'blue' : 'gold'}>
          {m === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'COD'}
        </Tag>
      ),
    },
    {
      title: 'Số Tiền Thực Nhận',
      dataIndex: 'totalPayNow',
      render: (val) => (
        <span className="font-sans font-bold tabular-nums text-[#2F7A4D]">
          +{Number(val || 0).toLocaleString('vi-VN')} ₫
        </span>
      ),
    },
    {
      title: 'Thời Điểm Ghi Nhận',
      dataIndex: 'paidAt',
      render: (t, r) => (
        <span className="text-xs text-[#6E4D42]">
          {new Date(t || r.updatedAt).toLocaleString('vi-VN')}
        </span>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[#F9F4EE]">
      {/* Header riêng của trang Admin */}
      <header className="sticky top-0 z-30 border-b border-[#E7D4C3] bg-[#4A2C2A] px-5 py-3.5 text-[#FFF7EE]">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-serif text-xl font-bold">LH Bakery — Trang Quản Trị</span>
            <Tag color="gold" style={{ borderRadius: 999, fontWeight: 700 }}>
              ADMIN
            </Tag>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button icon={<ReloadOutlined />} onClick={refreshAll} className="!rounded-full">
              Làm mới
            </Button>
            <Button
              type="primary"
              icon={<ArrowLeftOutlined />}
              onClick={onBackToShop}
              className="!rounded-full"
            >
              Về Web Chính
            </Button>
            {onLogout && (
              <Button
                danger
                icon={<LogoutOutlined />}
                onClick={onLogout}
                className="!rounded-full"
              >
                Đăng xuất
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-5">
        {/* 4 Ô thống kê nhanh */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5">
            <div className="text-xs font-semibold text-[#8C6B5E] uppercase">Tổng Số Mẫu Bánh</div>
            <div className="mt-1.5 font-sans text-3xl font-extrabold tracking-tight tabular-nums text-[#4A2C2A]">
              {products.length}
            </div>
          </div>
          <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5">
            <div className="text-xs font-semibold text-[#8C6B5E] uppercase">Bánh Đang Hết Hàng</div>
            <div className="mt-1.5 font-sans text-3xl font-extrabold tracking-tight tabular-nums text-[#C84357]">
              {outOfStockCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5">
            <div className="text-xs font-semibold text-[#8C6B5E] uppercase">
              Đơn Hàng Chờ Xử Lý / Đối Soát
            </div>
            <div className="mt-1.5 font-sans text-3xl font-extrabold tracking-tight tabular-nums text-[#D97706]">
              {ordersNeedingActionCount}
            </div>
          </div>
          <div className="rounded-2xl border border-[#EFE1D3] bg-white p-5">
            <div className="text-xs font-semibold text-[#8C6B5E] uppercase">
              Tổng Doanh Thu Thực Nhận
            </div>
            <div className="mt-1.5 font-sans text-2xl font-extrabold tracking-tight tabular-nums text-[#2F7A4D]">
              {Number(revenueStats.totalRevenue || 0).toLocaleString('vi-VN')} ₫
            </div>
          </div>
        </div>

        {/* Bố cục thanh chọn dọc bên trái + Nội dung chi tiết bên phải */}
        <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Thanh điều hướng dọc bên trái */}
          <aside className="w-full shrink-0 rounded-2xl border border-[#EFE1D3] bg-white p-3 shadow-2xs lg:sticky lg:top-20 lg:w-64">
            <div className="mb-2 px-2 text-[11px] font-bold tracking-wider text-[#8C6B5E] uppercase">
              Danh Mục Quản Trị
            </div>
            <nav className="flex flex-col gap-1">
              {[
                {
                  key: 'products',
                  label: 'Bánh Của Tiệm',
                  icon: <AppstoreOutlined />,
                },
                {
                  key: 'pending_orders',
                  label: 'Đơn Đang Duyệt',
                  icon: <BankOutlined />,
                  badge: pendingReviewOrders.length,
                  badgeColor: '#D97706',
                },
                {
                  key: 'approved_orders',
                  label: `Đơn Đã Duyệt (${approvedOrders.length})`,
                  icon: <CarOutlined className="text-[#2F7A4D]" />,
                },
                {
                  key: 'cancelled_orders',
                  label: `Đơn Đã Hủy (${cancelledOrders.length})`,
                  icon: <CloseCircleOutlined className="text-[#C84357]" />,
                },
                {
                  key: 'revenue',
                  label: 'Thống Kê Doanh Thu',
                  icon: <DollarOutlined />,
                },
                {
                  key: 'custom',
                  label: 'Báo Giá Bánh Custom',
                  icon: <BellOutlined />,
                  badge: pendingCustomCount,
                  badgeColor: '#C84357',
                },
                {
                  key: 'comments',
                  label: 'Comment Khách Hàng',
                  icon: <CommentOutlined />,
                  badge: pendingReviews.length,
                  badgeColor: '#C84357',
                },
                {
                  key: 'vouchers',
                  label: 'Cấu Hình Voucher',
                  icon: <GiftOutlined />,
                },
                {
                  key: 'banners',
                  label: 'Cấu Hình Banner Lễ Hội',
                  icon: <PictureOutlined />,
                },
              ].map((item) => {
                const isActive = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition sm:text-sm ${
                      isActive
                        ? 'bg-[#4A2C2A] text-[#FFF7EE] shadow-xs'
                        : 'text-[#5C3D35] hover:bg-[#FAF4ED] hover:text-[#B26943]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <Badge
                        count={item.badge}
                        size="small"
                        color={isActive ? '#C87D55' : item.badgeColor}
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Khung nội dung bên phải */}
          <section className="min-w-0 flex-1 rounded-2xl border border-[#EFE1D3] bg-white p-5 shadow-2xs">
            {activeTab === 'pending_orders' && (
              <div className="space-y-4">
                {pendingReviewOrders.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#8C6B5E]">
                    Không có đơn hàng nào đang chờ duyệt.
                  </div>
                ) : (
                  pendingReviewOrders.map(renderOrderCard)
                )}
              </div>
            )}

            {activeTab === 'approved_orders' && (
              <div className="space-y-4">
                {approvedOrders.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#8C6B5E]">
                    Chưa có đơn hàng nào đã duyệt.
                  </div>
                ) : (
                  approvedOrders.map(renderOrderCard)
                )}
              </div>
            )}

            {activeTab === 'cancelled_orders' && (
              <div className="space-y-4">
                {cancelledOrders.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#8C6B5E]">
                    Chưa có đơn hàng nào bị hủy.
                  </div>
                ) : (
                  cancelledOrders.map(renderOrderCard)
                )}
              </div>
            )}

            {activeTab === 'revenue' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#D4EFDF] bg-[#F4FBF7] p-4">
                    <div className="text-xs font-semibold text-[#2F7A4D] uppercase">
                      Tổng Doanh Thu ({revenueStats.totalPaidOrders} Đơn)
                    </div>
                    <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#1E6B3E]">
                      {Number(revenueStats.totalRevenue || 0).toLocaleString('vi-VN')} ₫
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] p-4">
                    <div className="text-xs font-semibold text-[#8C6B5E] uppercase">
                      Doanh Thu Hôm Nay
                    </div>
                    <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#4A2C2A]">
                      {Number(revenueStats.todayRevenue || 0).toLocaleString('vi-VN')} ₫
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] p-4">
                    <div className="text-xs font-semibold text-[#8C6B5E] uppercase">
                      Doanh Thu Tháng Này
                    </div>
                    <div className="mt-1 font-sans text-2xl font-extrabold tabular-nums text-[#C87D55]">
                      {Number(revenueStats.monthRevenue || 0).toLocaleString('vi-VN')} ₫
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#EFE1D3] bg-white p-4">
                    <div className="text-xs font-semibold text-[#8C6B5E] uppercase">
                      Theo Phương Thức
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#2E86C1]">Chuyển khoản:</span>
                        <strong className="font-sans tabular-nums">
                          {Number(revenueStats.bankRevenue || 0).toLocaleString('vi-VN')} ₫
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#D97706]">Tiền mặt COD:</span>
                        <strong className="font-sans tabular-nums">
                          {Number(revenueStats.codRevenue || 0).toLocaleString('vi-VN')} ₫
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                <RevenueCharts
                  revenueStats={revenueStats}
                  forecast={forecastData}
                  loadingForecast={loadingForecast}
                  onCalculateForecast={handleCalculateForecast}
                />

                <Table
                  rowKey="id"
                  loading={loadingRevenue}
                  columns={revenueColumns}
                  dataSource={revenueStats.orders || []}
                  pagination={{ pageSize: 10 }}
                />
              </div>
            )}

            {activeTab === 'products' && (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <Input
                    allowClear
                    placeholder="Tìm nhanh tên bánh..."
                    value={searchProduct}
                    onChange={(e) => setSearchProduct(e.target.value)}
                    style={{ maxWidth: 320 }}
                  />
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={openCreateModal}
                    className="!rounded-full !font-semibold"
                  >
                    Thêm bánh mới
                  </Button>
                </div>

                <Table
                  rowKey="id"
                  loading={loadingProducts}
                  columns={productColumns}
                  dataSource={filteredProducts}
                  pagination={{ pageSize: 10 }}
                />
              </div>
            )}

            {activeTab === 'custom' && (
              <div className="space-y-4">
                {loadingCustom && <div className="py-6 text-center text-xs">Đang tải...</div>}

                {directCustom.map((c) => {
                  const customerName = c.recipientName || c.user?.fullName || 'Khách hàng';
                  const customerContact = [c.recipientPhone, c.deliveryAddress]
                    .filter(Boolean)
                    .join(' • ');

                  return (
                    <div
                      key={c.id}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1]/70 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3.5">
                        {c.referenceImage && (
                          <img
                            src={c.referenceImage}
                            alt={c.cakeType}
                            className="h-20 w-20 shrink-0 rounded-xl object-cover"
                          />
                        )}
                        <div className="text-xs text-[#5C3D35]">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="font-serif text-base text-[#4A2C2A]">
                              {c.cakeType} ({c.size})
                            </strong>
                            {renderCustomStatus(c.status)}
                          </div>
                          <div className="mt-1">
                            Khách: <strong>{customerName}</strong>
                            {customerContact ? ` — ${customerContact}` : ''}
                          </div>
                          <div>
                            Màu: <strong>{c.color}</strong> • Chữ:{' '}
                            <strong>{c.inscription || 'Không'}</strong> • Ghi chú:{' '}
                            {c.otherNotes || 'Không'}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                            <span>
                              Giá khách mong muốn:{' '}
                              <strong className="text-[#C53048]">
                                {Number(c.desiredPrice || 0).toLocaleString('vi-VN')} ₫
                              </strong>
                            </span>
                            {c.finalPrice && (
                              <span>
                                Giá shop đã báo:{' '}
                                <strong className="text-[#2F7A4D]">
                                  {Number(c.finalPrice).toLocaleString('vi-VN')} ₫
                                </strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {c.status === 'PENDING' && (
                        <div className="flex shrink-0 gap-2">
                          <Button
                            type="primary"
                            icon={<CheckCircleOutlined />}
                            onClick={() => openReviewModal(c, 'DIRECT', 'QUOTE')}
                            className="!rounded-full"
                          >
                            Gửi báo giá
                          </Button>
                          <Button
                            danger
                            icon={<CloseCircleOutlined />}
                            onClick={() => openReviewModal(c, 'DIRECT', 'REJECT')}
                            className="!rounded-full"
                          >
                            Từ chối
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {cartCustom.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-dashed border-[#DFC3AB] bg-white p-4 sm:flex-row sm:items-center"
                  >
                    <div className="text-xs text-[#5C3D35]">
                      <div className="flex items-center gap-2">
                        <strong className="font-serif text-base text-[#4A2C2A]">
                          Đơn giỏ hàng #{o.orderCode}
                        </strong>
                        {renderCustomStatus(o.status)}
                      </div>
                      <div className="mt-1">
                        Khách: <strong>{o.recipientName}</strong>
                        {o.recipientPhone ? ` — ${o.recipientPhone}` : ''}
                        {o.deliveryAddress ? ` (${o.deliveryAddress})` : ''}
                      </div>
                      {o.items?.map((it) => (
                        <div key={it.id} className="mt-1 text-[#6E4D42]">
                          • {it.productName} (SL: {it.quantity})
                        </div>
                      ))}
                    </div>

                    {(o.status === 'WAITING_SHOP_CONFIRM' || o.status === 'PENDING') && (
                      <div className="flex shrink-0 gap-2">
                        <Button
                          type="primary"
                          icon={<CheckCircleOutlined />}
                          onClick={() => openReviewModal(o, 'CART_ORDER', 'QUOTE')}
                          className="!rounded-full"
                        >
                          Gửi báo giá
                        </Button>
                        <Button
                          danger
                          icon={<CloseCircleOutlined />}
                          onClick={() => openReviewModal(o, 'CART_ORDER', 'REJECT')}
                          className="!rounded-full"
                        >
                          Từ chối
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'vouchers' && <VoucherConfigPanel />}

            {activeTab === 'banners' && <BannerConfigPanel />}

            {activeTab === 'comments' && (() => {
              const unrepliedReviews = [...latestReviews]
                .filter((rev) => !rev.adminReply)
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

              return (
                <div className="space-y-5">
                  {/* Thanh tiêu đề & 2 tab trong Comment Khách Hàng */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D3] pb-3">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#4A2C2A]">
                        Comment Khách Hàng
                      </h3>
                      <p className="text-xs text-[#8C6B5E]">
                        Phản hồi các bình luận mới nhất hoặc xét duyệt bình luận đang tạm ẩn. Nhấn Làm mới để cập nhật.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { key: 'unreplied', label: `Comment Chưa Trả Lời (${unrepliedReviews.length})` },
                        { key: 'pending', label: `Comment Cần Duyệt (${pendingReviews.length})` },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setCommentTab(opt.key)}
                          className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                            commentTab === opt.key
                              ? 'border-[#4A2C2A] bg-[#4A2C2A] text-[#FFF7EE]'
                              : 'border-[#E6D5C5] bg-[#FAF4ED] text-[#6E4D42] hover:border-[#C87D55]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      <Button
                        icon={<ReloadOutlined />}
                        loading={loadingReviews}
                        onClick={() => loadModerationReviews(true)}
                        className="!rounded-full !font-semibold"
                      >
                        Làm mới
                      </Button>
                    </div>
                  </div>

                  {/* Tab 1: Comment Chưa Trả Lời (mới nhất xếp trước) */}
                  {commentTab === 'unreplied' && (
                    <div>
                      {unrepliedReviews.length === 0 ? (
                        <div className="rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] py-10 text-center text-xs text-[#8C6B5E]">
                          Tất cả bình luận mới đã được phản hồi.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {unrepliedReviews.map((rev) => renderLatestReviewCard(rev))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 2: Comment Cần Duyệt (tạm ẩn, chìm màu) */}
                  {commentTab === 'pending' && (
                    <div>
                      {pendingReviews.length === 0 ? (
                        <div className="rounded-2xl border border-[#EFE1D3] bg-[#FCF7F1] py-10 text-center text-xs text-[#8C6B5E]">
                          Hiện không có bình luận nào cần duyệt.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {pendingReviews.map((rev) => {
                            const busy = reviewActionId === rev.id;
                            const isSpam = rev.sentiment === 'SPAM';
                            return (
                              <div
                                key={rev.id}
                                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DDD7D0] bg-[#EFEDEA] p-4 text-[#6B6059] sm:flex-row sm:items-center"
                              >
                                <div className="min-w-0 flex-1 text-xs">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <strong className="text-sm text-[#574D47]">
                                      {rev.user?.fullName || 'Khách hàng'}
                                    </strong>
                                    <Tag color="default" style={{ margin: 0, color: '#6E635D' }}>
                                      {isSpam ? 'SPAM / QUẢNG CÁO' : 'VĂNG TỤC / VI PHẠM'}
                                    </Tag>
                                    <Tag color="default" style={{ margin: 0, color: '#8C7A70' }}>
                                      Tạm ẩn • Chờ duyệt
                                    </Tag>
                                    {rev.isSimulated && (
                                      <Tag color="default" style={{ margin: 0 }}>
                                        Giả lập
                                      </Tag>
                                    )}
                                    <span className="text-[11px] text-[#7D7068]">
                                      • Bánh: <strong>{rev.productName}</strong>
                                    </span>
                                  </div>

                                  <div className="mt-2 rounded-xl border border-[#DFDAD4] bg-[#F7F5F2] px-3 py-2 text-sm text-[#5E544E]">
                                    "{rev.content}"
                                  </div>

                                  <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[#7D7068]">
                                    <span>
                                      <strong>Lý do tạm ẩn:</strong>{' '}
                                      {rev.moderationReason || 'Vi phạm tiêu chuẩn cộng đồng'}
                                    </span>
                                    <span>{new Date(rev.createdAt).toLocaleString('vi-VN')}</span>
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-wrap gap-2">
                                  {onViewProduct && (
                                    <Button
                                      icon={<EyeOutlined />}
                                      onClick={() => handleJumpToReviewProduct(rev)}
                                      className="!rounded-full"
                                    >
                                      Xem trang bánh
                                    </Button>
                                  )}
                                  <Button
                                    type="primary"
                                    icon={<CheckCircleOutlined />}
                                    loading={busy}
                                    onClick={() => handleApproveReview(rev.id)}
                                    className="!rounded-full !bg-[#2F7A4D] !font-semibold"
                                  >
                                    Giữ lại (Duyệt)
                                  </Button>
                                  <Popconfirm
                                    title="Xóa vĩnh viễn bình luận này?"
                                    okText="Xóa"
                                    cancelText="Hủy"
                                    okButtonProps={{ danger: true }}
                                    onConfirm={() => handleDeleteModerationReview(rev.id)}
                                  >
                                    <Button
                                      danger
                                      icon={<DeleteOutlined />}
                                      loading={busy}
                                      className="!rounded-full !font-semibold"
                                    >
                                      Xóa bình luận
                                    </Button>
                                  </Popconfirm>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        </div>
      </main>

      {/* Modal Thêm / Sửa sản phẩm */}
      <Modal
        open={productModalOpen}
        onCancel={() => setProductModalOpen(false)}
        footer={null}
        centered
        title={editingProduct ? 'Chỉnh Sửa Sản Phẩm' : 'Thêm Bánh Mới'}
      >
        <Form form={productForm} layout="vertical" onFinish={handleSaveProduct} className="mt-3">
          <Form.Item
            name="name"
            label="Tên bánh"
            rules={[{ required: true, message: 'Nhập tên bánh' }]}
          >
            <Input />
          </Form.Item>
          <div className="grid grid-cols-2 gap-3">
            <Form.Item name="category" label="Danh mục">
              <Select options={CATEGORY_OPTIONS} />
            </Form.Item>
            <Form.Item name="badge" label="Nhãn (HOT / NEW / -10%)">
              <Input />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Form.Item name="priceNumber" label="Giá bán (₫)" rules={[{ required: true }]}>
              <InputNumber min={0} step={10000} className="!w-full" />
            </Form.Item>
            <Form.Item name="stock" label="Số lượng tồn kho" rules={[{ required: true }]}>
              <InputNumber min={0} className="!w-full" />
            </Form.Item>
          </div>
          <Form.Item
            name="image"
            label="Ảnh sản phẩm (Tải từ máy hoặc dán URL)"
            rules={[{ required: true, message: 'Vui lòng tải ảnh lên hoặc nhập link ảnh' }]}
          >
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <Upload
                  accept="image/*"
                  showUploadList={false}
                  beforeUpload={handleLocalImageSelect}
                >
                  <Button icon={<UploadOutlined />} className="!rounded-full">
                    Tải ảnh từ máy
                  </Button>
                </Upload>
                {imagePreview && (
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="h-14 w-14 rounded-xl border border-[#E7D4C3] object-cover"
                  />
                )}
              </div>
              <Input
                placeholder="Hoặc dán đường dẫn URL ảnh..."
                value={imagePreview}
                onChange={(e) => {
                  setImagePreview(e.target.value);
                  productForm.setFieldValue('image', e.target.value);
                }}
              />
            </div>
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={savingProduct}
            block
            className="!h-10 !rounded-full"
          >
            Lưu & Đồng bộ lên Web Chính
          </Button>
        </Form>
      </Modal>

      {/* Modal Báo giá / Từ chối bánh Custom */}
      <Modal
        open={Boolean(reviewTarget)}
        onCancel={() => setReviewTarget(null)}
        onOk={handleSubmitReview}
        confirmLoading={submittingReview}
        okText={reviewAction === 'QUOTE' ? 'Gửi báo giá cho khách' : 'Xác nhận từ chối'}
        cancelText="Hủy"
        centered
        title={
          reviewAction === 'QUOTE'
            ? 'Báo Giá Bánh Custom (Chờ Khách Đồng Ý)'
            : 'Từ Chối Yêu Cầu Bánh Custom'
        }
      >
        <div className="space-y-3 pt-2">
          {reviewAction === 'QUOTE' && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Giá shop báo (₫ — tối thiểu 300.000 ₫)</label>
              <InputNumber
                min={300000}
                step={10000}
                value={reviewFinalPrice}
                onChange={(v) => setReviewFinalPrice(v || 0)}
                className="!w-full"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Lời nhắn gửi tới khách hàng</label>
            <Input.TextArea
              rows={3}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                reviewAction === 'QUOTE'
                  ? 'VD: Mẫu này shop làm được với giá trên, bạn bấm Đồng ý để shop xác nhận đơn nhé...'
                  : 'Nhập lý do từ chối hoặc gợi ý mẫu khác...'
              }
            />
          </div>
        </div>
      </Modal>

      {/* Modal Admin hủy đơn kèm lý do */}
      <Modal
        open={Boolean(cancelOrderTarget)}
        onCancel={() => {
          if (!cancellingOrder) setCancelOrderTarget(null);
        }}
        onOk={handleConfirmAdminCancel}
        confirmLoading={cancellingOrder}
        okText="Xác nhận hủy đơn"
        okButtonProps={{ danger: true }}
        cancelText="Đóng"
        centered
        title={
          <span className="font-serif text-lg font-bold text-[#4A2C2A]">
            Hủy Đơn Hàng #{cancelOrderTarget?.orderCode}
          </span>
        }
      >
        <div className="space-y-3 pt-2">
          {cancelOrderTarget?.paymentMethod === 'BANK_TRANSFER' && (
            <div className="rounded-xl border border-[#F5D6B8] bg-[#FFF8F0] p-3 text-xs text-[#8C5230]">
              Đơn này thanh toán bằng chuyển khoản. Hệ thống sẽ thông báo cho khách biết tiền sẽ
              được hoàn lại trong khoảng <strong>5–10 phút</strong>.
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#5C3D35]">
              Lý do hủy đơn gửi tới khách hàng <span className="text-[#E0485C]">*</span>
            </label>
            <Input.TextArea
              rows={3}
              value={adminCancelReason}
              onChange={(e) => setAdminCancelReason(e.target.value)}
              placeholder="VD: Hết nguyên liệu mẫu bánh này, không liên hệ được số điện thoại nhận hàng..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}