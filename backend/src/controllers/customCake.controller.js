const customCakeService = require('../services/customCake.service');

const createOrder = async (req, res) => {
  try {
    const {
      referenceImage,
      size,
      cakeType,
      color,
      inscription,
      otherNotes,
      desiredPrice,
      recipientName,
      recipientPhone,
      deliveryAddress,
      deliveryTime,
    } = req.body || {};

    if (!size || !cakeType || !color || !desiredPrice) {
      return res.status(400).json({
        message: 'Vui lòng chọn đầy đủ kích thước, loại bánh, màu sắc và mức giá mong muốn.',
      });
    }

    const order = await customCakeService.createCustomCakeOrder({
      userId: req.user.id,
      referenceImage,
      size,
      cakeType,
      color,
      inscription,
      otherNotes,
      desiredPrice,
      recipientName: recipientName || req.user.fullName || 'Khách hàng',
      recipientPhone: recipientPhone || req.user.phone || '',
      deliveryAddress: deliveryAddress || '',
      deliveryTime: deliveryTime || null,
    });

    return res.status(201).json({
      message: 'Đã gửi yêu cầu bánh thiết kế! Vui lòng chờ LH Bakery báo giá.',
      order,
    });
  } catch (err) {
    console.error('Create custom cake order error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể gửi yêu cầu thiết kế bánh.' });
  }
};

const getMyOrders = async (req, res) => {
  try {
    const orders = await customCakeService.getMyCustomCakeOrders(req.user.id);
    return res.json({ orders });
  } catch (err) {
    console.error('Get custom cake orders error:', err);
    return res.status(500).json({ message: 'Không thể tải danh sách bánh thiết kế.' });
  }
};

const respondToQuote = async (req, res) => {
  try {
    const { action, paymentMethod, deliveryArea, deliveryAddress, recipientName, recipientPhone } =
      req.body || {}; // 'ACCEPT' | 'DECLINE'
    if (!['ACCEPT', 'DECLINE'].includes(action)) {
      return res.status(400).json({ message: 'Thao tác không hợp lệ.' });
    }

    const result = await customCakeService.respondToQuote(req.user.id, req.params.id, action, {
      paymentMethod,
      deliveryArea,
      deliveryAddress,
      recipientName,
      recipientPhone,
    });

    return res.json({
      message:
        action === 'ACCEPT'
          ? 'Bạn đã đồng ý báo giá! Đơn bánh thiết kế đã chuyển sang bước thanh toán & xử lý.'
          : 'Bạn đã từ chối báo giá và hủy yêu cầu này.',
      order: result.order,
      linkedOrder: result.linkedOrder,
    });
  } catch (err) {
    console.error('Respond to quote error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể cập nhật xác nhận báo giá.' });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  respondToQuote,
};