const prisma = require('../config/database');
const { crawlProducts } = require('./crawler.service');
const { notifyAllAdmins } = require('./order.service');

// 1. Lấy toàn bộ sản phẩm (đã đồng bộ) cho Admin
const getAllProducts = async () => {
  const data = await crawlProducts({ category: 'all', page: 1, limit: 300 });
  return data.products || [];
};

// 2. Thêm mới sản phẩm
const createProduct = async (payload) => {
  const priceNumber = Math.max(0, Number(payload.priceNumber || 0));
  const stock = Math.max(0, Number(payload.stock ?? 10));
  const id = `lh-${Date.now()}`;

  return prisma.product.create({
    data: {
      id,
      name: String(payload.name).trim(),
      category: payload.category || 'banh-kem',
      categoryLabel: payload.categoryLabel || 'Bánh kem',
      priceNumber,
      priceText: `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: payload.badge || 'NEW',
      image: payload.image || '',
      isDeleted: false,
    },
  });
};

// 3. Sửa thông tin hoặc cập nhật tồn kho sản phẩm (upsert để sửa được cả bánh crawl lẫn bánh mới)
const updateProduct = async (id, payload) => {
  const priceNumber = Math.max(0, Number(payload.priceNumber || 0));
  const stock = Math.max(0, Number(payload.stock ?? 0));

  return prisma.product.upsert({
    where: { id },
    update: {
      name: payload.name ? String(payload.name).trim() : undefined,
      category: payload.category,
      categoryLabel: payload.categoryLabel,
      priceNumber,
      priceText: `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: payload.badge ?? '',
      image: payload.image,
      isDeleted: false,
    },
    create: {
      id,
      name: String(payload.name || 'Bánh kem LH Bakery').trim(),
      category: payload.category || 'banh-kem',
      categoryLabel: payload.categoryLabel || 'Bánh kem',
      priceNumber,
      priceText: `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: payload.badge || '',
      image: payload.image || '',
      isDeleted: false,
    },
  });
};

// 4. Cập nhật nhanh số lượng bánh (báo số lượng tồn kho)
const updateProductStock = async (id, stockValue, fallbackProduct = {}) => {
  const stock = Math.max(0, Number(stockValue ?? 0));
  const priceNumber = Math.max(0, Number(fallbackProduct.priceNumber || 0));

  return prisma.product.upsert({
    where: { id },
    update: {
      stock,
      isOutOfStock: stock <= 0,
    },
    create: {
      id,
      name: fallbackProduct.name || 'Bánh kem LH Bakery',
      category: fallbackProduct.category || 'banh-kem',
      categoryLabel: fallbackProduct.categoryLabel || 'Bánh kem',
      priceNumber,
      priceText: fallbackProduct.priceText || `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: fallbackProduct.badge || '',
      image: fallbackProduct.image || '',
      isDeleted: false,
    },
  });
};

// 5. Xóa sản phẩm (đánh dấu isDeleted = true để ẩn khỏi web chính)
const deleteProduct = async (id, fallbackProduct = {}) => {
  return prisma.product.upsert({
    where: { id },
    update: { isDeleted: true },
    create: {
      id,
      name: fallbackProduct.name || 'Đã xóa',
      image: fallbackProduct.image || '',
      isDeleted: true,
    },
  });
};

// 6. Lấy danh sách bánh Custom chờ duyệt & lịch sử duyệt
const getCustomOrders = async () => {
  let directCustomOrders = [];
  let cartCustomOrders = [];

  try {
    if (prisma.customCakeOrder) {
      directCustomOrders = await prisma.customCakeOrder.findMany({
        include: { user: { select: { id: true, fullName: true, email: true, phone: true } } },
        orderBy: { createdAt: 'desc' },
      });
    }
  } catch (err) {
    console.error('Lỗi query customCakeOrder:', err.message);
  }

  try {
    if (prisma.order) {
      cartCustomOrders = await prisma.order.findMany({
        where: { hasCustomItems: true },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          items: { where: { isCustom: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }
  } catch (err) {
    console.error('Lỗi query cartCustomOrders:', err.message);
  }

  return { directCustomOrders, cartCustomOrders };
};

// 7. Báo giá / Từ chối đơn bánh Custom & gửi thông báo Popup cho khách hàng
const reviewCustomOrder = async ({ sourceType, id, action, finalPrice, adminNote }) => {
  const isQuote = action === 'QUOTE' || action === 'APPROVE';
  const nextStatus = isQuote ? 'QUOTED' : 'CANCELLED';
  const priceText = finalPrice ? `${Number(finalPrice).toLocaleString('vi-VN')} ₫` : null;

  if (sourceType === 'CART_ORDER') {
    const order = await prisma.order.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(isQuote && finalPrice ? { totalPayNow: Number(finalPrice) } : {}),
      },
    });

    await prisma.notification.create({
      data: {
        userId: order.userId,
        type: isQuote ? 'CUSTOM_QUOTE' : 'CUSTOM_REPLY',
        orderId: order.id,
        title: isQuote
          ? `Shop đã báo giá bánh thiết kế #${order.orderCode}`
          : `Shop chưa thể nhận mẫu bánh #${order.orderCode}`,
        message: isQuote
          ? `Giá shop đề xuất: ${priceText || 'Liên hệ'}. ${adminNote || 'Vui lòng bấm Đồng ý để xác nhận duyệt đơn.'}`
          : `Rất tiếc, đơn bánh custom #${order.orderCode} chưa thể thực hiện. Lý do: ${adminNote || 'Vui lòng liên hệ 0395566131.'}`,
      },
    });

    return order;
  }

  const customOrder = await prisma.customCakeOrder.update({
    where: { id },
    data: {
      status: nextStatus,
      finalPrice: finalPrice ? Number(finalPrice) : null,
      adminNote: adminNote || null,
    },
  });

  await prisma.notification.create({
    data: {
      userId: customOrder.userId,
      type: isQuote ? 'CUSTOM_QUOTE' : 'CUSTOM_REPLY',
      orderId: customOrder.id,
      title: isQuote
        ? `Shop đã báo giá mẫu bánh (${customOrder.cakeType})`
        : `Phản hồi yêu cầu bánh thiết kế (${customOrder.cakeType})`,
      message: isQuote
        ? `Giá báo cho mẫu ${customOrder.cakeType} (${customOrder.size}): ${priceText || 'Liên hệ'}. ${adminNote || 'Vui lòng xác nhận Đồng ý để shop tiến hành làm bánh.'}`
        : `Yêu cầu bánh ${customOrder.cakeType} chưa thể thực hiện. Ghi chú: ${adminNote || 'Vui lòng liên hệ 0395566131.'}`,
    },
  });

  return customOrder;
};

// 8. Lấy toàn bộ đơn hàng cho Admin quản lý thanh toán & vận chuyển
const getAllOrders = async () => {
  return prisma.order.findMany({
    include: {
      user: { select: { id: true, fullName: true, email: true, phone: true } },
      items: true,
    },
    orderBy: { createdAt: 'desc' },
  });
};

// 9. Admin xác nhận đã nhận chuyển khoản ngân hàng -> cộng doanh thu & báo khách
const confirmBankTransfer = async (orderId) => {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  const order = await prisma.order.update({
    where: { id: orderId },
    data: {
      paymentStatus: 'PAID',
      status: 'CONFIRMED',
      revenueRecorded: false,
      paidAt: new Date(),
    },
    include: { items: true },
  });

  await prisma.notification.create({
    data: {
      userId: order.userId,
      type: 'PAYMENT_SUCCESS',
      orderId: order.id,
      title: `Thanh toán thành công đơn #${order.orderCode}`,
      message: `LH Bakery đã xác nhận nhận chuyển khoản ${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫. Bánh của bạn đang được chuẩn bị!`,
    },
  });

  return order;
};

// 10. Admin cập nhật trạng thái vận chuyển (PREPARING | SHIPPING | DELIVERED | CANCELLED)
// 10. Admin cập nhật trạng thái vận chuyển (PREPARING | SHIPPING | DELIVERED | COMPLETED | CANCELLED)
const updateOrderShippingStatus = async (orderId, nextStatus, cancelReason = '') => {
  const allowedStatuses = ['PREPARING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'];
  if (!allowedStatuses.includes(nextStatus)) {
    const err = new Error('Trạng thái vận chuyển không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  const data = { status: nextStatus };

  if (nextStatus === 'CANCELLED') {
    const cleanReason = String(cancelReason || '').trim();
    if (!cleanReason) {
      const err = new Error('Vui lòng nhập lý do hủy đơn hàng.');
      err.statusCode = 400;
      throw err;
    }
    data.cancelReason = cleanReason;
    data.cancelledAt = new Date();
    data.revenueRecorded = false;
  }

  if (nextStatus === 'SHIPPING') data.shippedAt = new Date();
  if (nextStatus === 'DELIVERED' || nextStatus === 'COMPLETED') data.deliveredAt = new Date();

  const order = await prisma.order.update({
    where: { id: orderId },
    data,
    include: { items: true },
  });

  const isBankTransfer = order.paymentMethod === 'BANK_TRANSFER';
  const statusTextMap = {
    PREPARING: 'LH Bakery đang chuẩn bị bánh cho đơn hàng của bạn.',
    SHIPPING: 'Đơn hàng đã được gửi đi và đang trên đường giao đến bạn.',
    DELIVERED: 'Đơn hàng đã được giao tới địa chỉ của bạn.',
    COMPLETED: 'Đơn hàng đã hoàn tất. Cảm ơn bạn đã ủng hộ LH Bakery!',
    CANCELLED: isBankTransfer
      ? `Đơn hàng #${order.orderCode} đã bị cửa hàng hủy. Lý do: ${order.cancelReason}. Nếu bạn đã chuyển khoản, tiền sẽ được hoàn lại trong khoảng 5–10 phút.`
      : `Đơn hàng #${order.orderCode} đã bị cửa hàng hủy. Lý do: ${order.cancelReason}`,
  };

  await prisma.notification.create({
    data: {
      userId: order.userId,
      type: nextStatus === 'CANCELLED' ? 'ORDER_CANCELLED' : 'ORDER_SHIPPING_UPDATE',
      orderId: order.id,
      title:
        nextStatus === 'CANCELLED'
          ? `Đơn hàng #${order.orderCode} đã bị hủy`
          : `Cập nhật vận chuyển đơn #${order.orderCode}`,
      message: statusTextMap[nextStatus] || `Trạng thái đơn: ${nextStatus}`,
    },
  });

  // Nếu là đơn COD đã giao nhưng chưa đối soát tiền -> nhắc Admin xác nhận đã nhận tiền chưa
  if (order.paymentMethod === 'COD' && nextStatus === 'DELIVERED' && order.paymentStatus !== 'PAID') {
    await notifyAllAdmins({
      type: 'ADMIN_COD_VERIFY',
      orderId: order.id,
      title: `Đối soát tiền COD đơn #${order.orderCode}`,
      message: `Đơn COD #${order.orderCode} (${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫) đã giao. Vui lòng xác nhận Đã nhận tiền hoặc Chưa nhận tiền.`,
    });
  }

  return order;
};

// 11. Admin xác nhận đã nhận tiền COD hay chưa (received: true | false)
const confirmCodPayment = async (orderId, received) => {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  return prisma.order.update({
    where: { id: orderId },
    data: received
      ? {
          paymentStatus: 'PAID',
          status: 'COMPLETED',
          revenueRecorded: true,
          paidAt: new Date(),
        }
      : {
          paymentStatus: 'UNPAID',
          revenueRecorded: false,
          paidAt: null,
        },
    include: { items: true },
  });
};

// 12. Thống kê doanh thu (chỉ tính các đơn đã xác nhận nhận tiền: revenueRecorded = true)
const getRevenueStats = async () => {
  const paidOrders = await prisma.order.findMany({
    where: { revenueRecorded: true },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
    },
    orderBy: { paidAt: 'desc' },
  });

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let totalRevenue = 0;
  let todayRevenue = 0;
  let monthRevenue = 0;
  let bankRevenue = 0;
  let codRevenue = 0;

  for (const o of paidOrders) {
    const amount = Number(o.totalPayNow || 0);
    const paidDate = o.paidAt ? new Date(o.paidAt) : new Date(o.updatedAt);

    totalRevenue += amount;
    if (paidDate >= startOfToday) todayRevenue += amount;
    if (paidDate >= startOfMonth) monthRevenue += amount;
    if (o.paymentMethod === 'BANK_TRANSFER') bankRevenue += amount;
    else codRevenue += amount;
  }

  return {
    totalRevenue,
    todayRevenue,
    monthRevenue,
    bankRevenue,
    codRevenue,
    totalPaidOrders: paidOrders.length,
    orders: paidOrders,
  };
};

module.exports = {
  getAllProducts,
  createProduct,
  updateProduct,
  updateProductStock,
  deleteProduct,
  getCustomOrders,
  reviewCustomOrder,
  getAllOrders,
  confirmBankTransfer,
  updateOrderShippingStatus,
  confirmCodPayment,
  getRevenueStats,
};