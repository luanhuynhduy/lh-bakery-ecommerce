// backend/src/controllers/admin.controller.js
const adminService = require('../services/admin.service');
const siteConfigService = require('../services/siteConfig.service');

const getProducts = async (req, res) => {
  try {
    const products = await adminService.getAllProducts();
    return res.json({ products });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể tải danh sách sản phẩm.' });
  }
};

const createProduct = async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.name || !body.image) {
      return res.status(400).json({ message: 'Vui lòng nhập tên bánh và đường dẫn ảnh.' });
    }
    const product = await adminService.createProduct(body);
    return res.status(201).json({ message: 'Đã thêm sản phẩm mới!', product });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể thêm sản phẩm.' });
  }
};

const updateProduct = async (req, res) => {
  try {
    const product = await adminService.updateProduct(req.params.id, req.body || {});
    return res.json({ message: 'Đã cập nhật sản phẩm!', product });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể cập nhật sản phẩm.' });
  }
};

const updateStock = async (req, res) => {
  try {
    const body = req.body || {};
    const product = await adminService.updateProductStock(
      req.params.id,
      body.stock,
      body.fallbackProduct
    );
    return res.json({ message: 'Đã cập nhật số lượng tồn kho!', product });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message || 'Không thể cập nhật số lượng bánh.' });
  }
};

const deleteProduct = async (req, res) => {
  try {
    await adminService.deleteProduct(req.params.id, req.body);
    return res.json({ message: 'Đã xóa sản phẩm khỏi cửa hàng!' });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể xóa sản phẩm.' });
  }
};

const getCustomOrders = async (req, res) => {
  try {
    const data = await adminService.getCustomOrders();
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ message: 'Không thể tải danh sách bánh custom.' });
  }
};

const reviewCustomOrder = async (req, res) => {
  try {
    const { sourceType, action, finalPrice, adminNote } = req.body || {};
    const result = await adminService.reviewCustomOrder({
      sourceType,
      id: req.params.id,
      action,
      finalPrice,
      adminNote,
    });
    const isQuote = action === 'QUOTE' || action === 'APPROVE';
    return res.json({
      message: isQuote
        ? 'Đã gửi báo giá! Đang chờ khách hàng xác nhận đồng ý.'
        : 'Đã từ chối và thông báo cho khách!',
      result,
    });
  } catch (err) {
    console.error('Review custom order error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể xử lý yêu cầu bánh custom.' });
  }
};

// --- QUẢN LÝ ĐƠN HÀNG, THANH TOÁN & DOANH THU ---

const getAllOrders = async (req, res) => {
  try {
    const orders = await adminService.getAllOrders();
    return res.json({ orders });
  } catch (err) {
    console.error('Get all orders error:', err);
    return res.status(500).json({ message: 'Không thể tải danh sách đơn hàng.' });
  }
};

const confirmBankTransfer = async (req, res) => {
  try {
    const order = await adminService.confirmBankTransfer(req.params.id);
    return res.json({
      message: `Đã xác nhận chuyển khoản đơn #${order.orderCode}! Đơn hàng sẵn sàng chuẩn bị và giao hàng.`,
      order,
    });
  } catch (err) {
    console.error('Confirm bank transfer error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể xác nhận chuyển khoản.' });
  }
};

const updateOrderShippingStatus = async (req, res) => {
  try {
    const { status, cancelReason } = req.body || {};
    const order = await adminService.updateOrderShippingStatus(
      req.params.id,
      status,
      cancelReason
    );
    return res.json({
      message:
        status === 'CANCELLED'
          ? `Đã hủy đơn #${order.orderCode} và gửi lý do cho khách hàng!`
          : `Đã cập nhật trạng thái đơn #${order.orderCode} thành ${status}!`,
      order,
    });
  } catch (err) {
    console.error('Update shipping status error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể cập nhật trạng thái vận chuyển.' });
  }
};

const confirmCodPayment = async (req, res) => {
  try {
    const received = Boolean(req.body?.received);
    const order = await adminService.confirmCodPayment(req.params.id, received);
    return res.json({
      message: received
        ? `Đã xác nhận nhận tiền COD đơn #${order.orderCode} và cộng vào doanh thu!`
        : `Đã đánh dấu đơn #${order.orderCode} chưa nhận được tiền.`,
      order,
    });
  } catch (err) {
    console.error('Confirm COD payment error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể cập nhật đối soát COD.' });
  }
};

const getRevenueStats = async (req, res) => {
  try {
    const stats = await adminService.getRevenueStats();
    return res.json(stats);
  } catch (err) {
    console.error('Get revenue stats error:', err);
    return res.status(500).json({ message: 'Không thể tải thống kê doanh thu.' });
  }
};

const getRevenueForecast = async (req, res) => {
  try {
    const forecast = await adminService.getRevenueForecast();
    return res.json({ forecast });
  } catch (err) {
    console.error('Get revenue forecast error:', err);
    return res.status(500).json({ message: 'Không thể tính toán dự đoán xu hướng tháng tới.' });
  }
};

const getModerationReviews = async (req, res) => {
  try {
    const data = await adminService.getModerationReviews();
    return res.json(data);
  } catch (err) {
    console.error('Get moderation reviews error:', err);
    return res.status(500).json({ message: 'Không thể tải danh sách bình luận cần duyệt.' });
  }
};

const approveReview = async (req, res) => {
  try {
    const review = await adminService.approveReview(req.params.id);
    return res.json({ message: 'Đã giữ lại và duyệt hiển thị bình luận!', review });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể duyệt bình luận.' });
  }
};

const deleteReview = async (req, res) => {
  try {
    await adminService.deleteReviewByAdmin(req.params.id);
    return res.json({ message: 'Đã xóa bình luận vi phạm!' });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể xóa bình luận.' });
  }
};

const toggleReviewLike = async (req, res) => {
  try {
    const result = await adminService.toggleReviewLike(req.params.id, req.body?.liked);
    return res.json({
      message: result.adminLiked ? 'Đã thả tim bình luận!' : 'Đã bỏ thả tim bình luận.',
      ...result,
    });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể thả tim bình luận.' });
  }
};

const replyToReview = async (req, res) => {
  try {
    const result = await adminService.replyToReview(req.params.id, req.body?.reply);
    return res.json({ message: 'Đã gửi phản hồi của LH Bakery!', ...result });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể phản hồi bình luận.' });
  }
};

const deleteReviewReply = async (req, res) => {
  try {
    const result = await adminService.deleteReviewReply(req.params.id);
    return res.json({ message: 'Đã xóa phản hồi.', ...result });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể xóa phản hồi.' });
  }
};

// --- CẤU HÌNH VOUCHER MINIGAME, CHIẾN DỊCH VOUCHER & BANNER LỄ HỘI ---

const getMinigameConfig = async (_req, res) => {
  try {
    const config = await siteConfigService.getMinigameConfig();
    return res.json({ config });
  } catch (err) {
    console.error('Get minigame config error:', err);
    return res.status(500).json({ message: 'Không thể tải cấu hình Minigame.' });
  }
};

const saveMinigameConfig = async (req, res) => {
  try {
    const config = await siteConfigService.saveMinigameConfig(req.body);
    return res.json({ message: 'Đã lưu cấu hình Voucher cho Minigame!', config });
  } catch (err) {
    console.error('Save minigame config error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể lưu cấu hình Minigame.' });
  }
};

const resetMinigameConfig = async (_req, res) => {
  try {
    const config = await siteConfigService.resetMinigameConfig();
    return res.json({ message: 'Đã khôi phục cấu hình Minigame về mặc định!', config });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể khôi phục cấu hình Minigame.' });
  }
};

const getAdminVouchers = async (req, res) => {
  try {
    const data = await siteConfigService.getAdminVoucherOverview(req.query);
    return res.json(data);
  } catch (err) {
    console.error('Get admin vouchers error:', err);
    return res.status(500).json({ message: 'Không thể tải dữ liệu quản lý Voucher.' });
  }
};

const createVoucherCampaign = async (req, res) => {
  try {
    const campaign = await siteConfigService.createVoucherCampaign(req.body);
    return res.status(201).json({ message: 'Đã tạo chiến dịch Voucher mới!', campaign });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể tạo chiến dịch Voucher.' });
  }
};

const updateVoucherCampaign = async (req, res) => {
  try {
    const campaign = await siteConfigService.updateVoucherCampaign(req.params.id, req.body);
    return res.json({ message: 'Đã cập nhật chiến dịch Voucher!', campaign });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể cập nhật chiến dịch Voucher.' });
  }
};

const deleteVoucherCampaign = async (req, res) => {
  try {
    await siteConfigService.deleteVoucherCampaign(req.params.id);
    return res.json({ message: 'Đã xóa chiến dịch Voucher!' });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể xóa chiến dịch Voucher.' });
  }
};

const distributeVouchers = async (req, res) => {
  try {
    const result = await siteConfigService.distributeVoucherToCustomers(req.body);
    return res.status(201).json({
      message: `Đã phát tặng voucher thành công cho ${result.count} khách hàng!`,
      ...result,
    });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể phát tặng voucher.' });
  }
};

const revokeVoucher = async (req, res) => {
  try {
    await siteConfigService.revokeIssuedVoucher(req.params.id);
    return res.json({ message: 'Đã thu hồi voucher chưa sử dụng!' });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể thu hồi voucher.' });
  }
};

const getBannerConfig = async (_req, res) => {
  try {
    const config = await siteConfigService.getBannerConfig();
    return res.json({ config, presets: siteConfigService.FESTIVAL_PRESETS });
  } catch (err) {
    console.error('Get banner config error:', err);
    return res.status(500).json({ message: 'Không thể tải cấu hình Banner.' });
  }
};

const saveBannerConfig = async (req, res) => {
  try {
    const config = await siteConfigService.saveBannerConfig(req.body);
    return res.json({ message: 'Đã cập nhật Banner Trang Chủ!', config });
  } catch (err) {
    console.error('Save banner config error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể lưu cấu hình Banner.' });
  }
};

const resetBannerConfig = async (_req, res) => {
  try {
    const config = await siteConfigService.resetBannerConfig();
    return res.json({ message: 'Đã khôi phục Banner mặc định!', config });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể khôi phục Banner mặc định.' });
  }
};

module.exports = {
  getProducts,
  createProduct,
  updateProduct,
  updateStock,
  deleteProduct,
  getCustomOrders,
  reviewCustomOrder,
  getAllOrders,
  confirmBankTransfer,
  updateOrderShippingStatus,
  confirmCodPayment,
  getRevenueStats,
  getRevenueForecast,
  getModerationReviews,
  toggleReviewLike,
  replyToReview,
  deleteReviewReply,
  approveReview,
  deleteReview,
  getMinigameConfig,
  saveMinigameConfig,
  resetMinigameConfig,
  getAdminVouchers,
  createVoucherCampaign,
  updateVoucherCampaign,
  deleteVoucherCampaign,
  distributeVouchers,
  revokeVoucher,
  getBannerConfig,
  saveBannerConfig,
  resetBannerConfig,
};