// backend/src/controllers/admin.controller.js
const adminService = require('../services/admin.service');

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
    if (!req.body.name || !req.body.image) {
      return res.status(400).json({ message: 'Vui lòng nhập tên bánh và đường dẫn ảnh.' });
    }
    const product = await adminService.createProduct(req.body);
    return res.status(201).json({ message: 'Đã thêm sản phẩm mới!', product });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể thêm sản phẩm.' });
  }
};

const updateProduct = async (req, res) => {
  try {
    const product = await adminService.updateProduct(req.params.id, req.body);
    return res.json({ message: 'Đã cập nhật sản phẩm!', product });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể cập nhật sản phẩm.' });
  }
};

const updateStock = async (req, res) => {
  try {
    const product = await adminService.updateProductStock(
      req.params.id,
      req.body.stock,
      req.body.fallbackProduct
    );
    return res.json({ message: 'Đã cập nhật số lượng tồn kho!', product });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể cập nhật số lượng bánh.' });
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
    const { sourceType, action, finalPrice, adminNote } = req.body;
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
    return res.status(500).json({ message: 'Không thể xử lý yêu cầu bánh custom.' });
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
      message: `Đã xác nhận chuyển khoản đơn #${order.orderCode} và cộng vào doanh thu!`,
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
    const { status, cancelReason } = req.body;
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
    const received = Boolean(req.body.received);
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
};