// backend/src/controllers/order.controller.js
const orderService = require('../services/order.service');

const createOrder = async (req, res) => {
  try {
    const {
      recipientName,
      recipientPhone,
      deliveryArea,
      deliveryAddress,
      deliveryNote,
      paymentMethod,
      items,
      voucherId,
    } = req.body;

    if (!recipientName || !recipientPhone || !deliveryArea || !deliveryAddress) {
      return res.status(400).json({
        message: 'Vui lòng nhập đầy đủ tên người nhận, số điện thoại, khu vực và địa chỉ chính xác.',
      });
    }

    const result = await orderService.createOrder({
      userId: req.user.id,
      recipientName,
      recipientPhone,
      deliveryArea,
      deliveryAddress,
      deliveryNote,
      paymentMethod,
      items,
      voucherId,
    });

    return res.status(201).json({
      message: 'Đặt hàng thành công!',
      ...result,
    });
  } catch (err) {
    console.error('Create order error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể tạo đơn hàng.' });
  }
};

const getMyOrders = async (req, res) => {
  try {
    const orders = await orderService.getMyOrders(req.user.id);
    return res.json({ orders });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể tải lịch sử đơn hàng.' });
  }
};

const confirmReceived = async (req, res) => {
  try {
    const order = await orderService.customerConfirmReceived(req.user.id, req.params.id);
    return res.json({
      message:
        order.paymentMethod === 'COD'
          ? 'Đã xác nhận nhận hàng & thanh toán COD! Cửa hàng sẽ sớm đối soát đơn của bạn.'
          : 'Cảm ơn bạn đã xác nhận nhận hàng thành công!',
      order,
    });
  } catch (err) {
    console.error('Confirm received error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể xác nhận đã nhận hàng.' });
  }
};

const getAccountSummary = async (req, res) => {
  try {
    const data = await orderService.getAccountSummary(req.user.id);
    return res.json(data);
  } catch (err) {
    console.error('Account summary error:', err);
    return res.status(500).json({ message: 'Không thể tải thông tin tài khoản.' });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const result = await orderService.customerCancelOrder(
      req.user.id,
      req.params.id,
      req.body.reason
    );
    const isBank = result.order.paymentMethod === 'BANK_TRANSFER';
    return res.json({
      message: isBank
        ? 'Đã hủy đơn hàng. Tiền chuyển khoản sẽ được hoàn lại trong khoảng 5–10 phút.'
        : 'Đã hủy đơn hàng thành công.',
      ...result,
    });
  } catch (err) {
    console.error('Cancel order error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể hủy đơn hàng.' });
  }
};

const reviewOrder = async (req, res) => {
  try {
    const result = await orderService.submitOrderReview(req.user.id, req.params.id, {
      rating: req.body.rating,
      comment: req.body.comment,
    });
    return res.json({
      message: `Cảm ơn bạn đã đánh giá! Bạn được cộng +1 điểm tích lũy (Hiện có: ${result.loyaltyPoints} điểm).`,
      ...result,
    });
  } catch (err) {
    console.error('Review order error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể gửi đánh giá đơn hàng.' });
  }
};

const redeemPoints = async (req, res) => {
  try {
    const result = await orderService.redeemLoyaltyPoints(req.user.id);
    return res.json({
      message: `Đổi điểm thành công! Bạn nhận được: ${result.voucher.title}`,
      ...result,
    });
  } catch (err) {
    console.error('Redeem points error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể đổi điểm tích lũy.' });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  confirmReceived,
  getAccountSummary,
  cancelOrder,
  reviewOrder,
  redeemPoints,
};