const prisma = require('../config/database');
const { crawlProducts } = require('./crawler.service');
const {
  notifyAllAdmins,
  adjustStandardProductStock,
  restoreOrderVoucher,
} = require('./order.service');
const { attachReviewAdminMeta } = require('./review.service');
const { generateNextMonthForecast } = require('./forecast.service');

// 1. Lấy toàn bộ sản phẩm (đã đồng bộ) cho Admin
const getAllProducts = async () => {
  const data = await crawlProducts({ category: 'all', page: 1, limit: 300 });
  return data.products || [];
};

// 2. Thêm mới sản phẩm
const createProduct = async (payload = {}) => {
  const name = String(payload.name || '').trim();
  if (!name) {
    const err = new Error('Vui lòng nhập tên bánh.');
    err.statusCode = 400;
    throw err;
  }
  const rawPrice = Number(payload.priceNumber ?? 0);
  const rawStock = Number(payload.stock ?? 10);
  if (!Number.isFinite(rawPrice) || rawPrice < 0 || !Number.isFinite(rawStock) || rawStock < 0) {
    const err = new Error('Giá bán và tồn kho phải là số không âm hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  const priceNumber = Math.round(rawPrice);
  const stock = Math.round(rawStock);
  const id = `lh-${Date.now()}`;

  return prisma.product.create({
    data: {
      id,
      name,
      category: payload.category || 'banh-kem',
      categoryLabel: payload.categoryLabel || 'Bánh kem',
      priceNumber,
      priceText: `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: payload.badge || 'NEW',
      image: payload.image || '',
      sourceUrl: payload.sourceUrl || `lh://product/${id}`,
      isDeleted: false,
    },
  });
};

// 3. Sửa thông tin hoặc cập nhật tồn kho sản phẩm (upsert để sửa được cả bánh crawl lẫn bánh mới)
const updateProduct = async (id, payload = {}) => {
  const existing = await prisma.product.findUnique({ where: { id } });

  const rawPrice =
    payload.priceNumber !== undefined ? Number(payload.priceNumber) : Number(existing?.priceNumber ?? 0);
  const rawStock =
    payload.stock !== undefined ? Number(payload.stock) : Number(existing?.stock ?? 0);

  if (!Number.isFinite(rawPrice) || rawPrice < 0 || !Number.isFinite(rawStock) || rawStock < 0) {
    const err = new Error('Giá bán và tồn kho phải là số không âm hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const priceNumber = Math.round(rawPrice);
  const stock = Math.round(rawStock);

  return prisma.product.upsert({
    where: { id },
    update: {
      name: payload.name ? String(payload.name).trim() : undefined,
      category: payload.category !== undefined ? payload.category : undefined,
      categoryLabel: payload.categoryLabel !== undefined ? payload.categoryLabel : undefined,
      priceNumber,
      priceText: `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: payload.badge !== undefined ? payload.badge : undefined,
      image: payload.image !== undefined ? payload.image : undefined,
      sourceUrl: existing?.sourceUrl || payload.sourceUrl || `lh://product/${id}`,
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
      sourceUrl: payload.sourceUrl || `lh://product/${id}`,
      isDeleted: false,
    },
  });
};

// 4. Cập nhật nhanh số lượng bánh (báo số lượng tồn kho)
const updateProductStock = async (id, stockValue, fallbackProduct = {}) => {
  const rawStock = Number(stockValue);
  if (!Number.isFinite(rawStock) || rawStock < 0) {
    const err = new Error('Số lượng tồn kho phải là số nguyên không âm.');
    err.statusCode = 400;
    throw err;
  }
  const stock = Math.round(rawStock);
  const rawPrice = Number(fallbackProduct?.priceNumber || 0);
  const priceNumber = Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice) : 0;

  return prisma.product.upsert({
    where: { id },
    update: {
      stock,
      isOutOfStock: stock <= 0,
    },
    create: {
      id,
      name: fallbackProduct?.name || 'Bánh kem LH Bakery',
      category: fallbackProduct?.category || 'banh-kem',
      categoryLabel: fallbackProduct?.categoryLabel || 'Bánh kem',
      priceNumber,
      priceText: fallbackProduct?.priceText || `${priceNumber.toLocaleString('vi-VN')} ₫`,
      stock,
      isOutOfStock: stock <= 0,
      badge: fallbackProduct?.badge || '',
      image: fallbackProduct?.image || '',
      sourceUrl: fallbackProduct?.sourceUrl || `lh://product/${id}`,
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
  if (!['QUOTE', 'APPROVE', 'REJECT'].includes(action)) {
    const err = new Error('Thao tác báo giá không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const isQuote = action === 'QUOTE' || action === 'APPROVE';
  const nextStatus = isQuote ? 'QUOTED' : 'CANCELLED';

  let parsedPrice = null;
  if (isQuote) {
    const numeric = Number(finalPrice);
    if (!Number.isFinite(numeric) || numeric < 300000 || numeric > 500000000) {
      const err = new Error('Giá báo bánh thiết kế phải từ 300.000 ₫ trở lên.');
      err.statusCode = 400;
      throw err;
    }
    parsedPrice = Math.round(numeric);
  }
  const priceText = parsedPrice ? `${parsedPrice.toLocaleString('vi-VN')} ₫` : null;

  if (sourceType === 'CART_ORDER') {
    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!existing) {
        const err = new Error('Không tìm thấy đơn hàng bánh thiết kế.');
        err.statusCode = 404;
        throw err;
      }
      if (!['WAITING_SHOP_CONFIRM', 'PENDING', 'QUOTED'].includes(existing.status)) {
        const err = new Error('Đơn bánh thiết kế này đã được xử lý và không thể báo giá lại.');
        err.statusCode = 400;
        throw err;
      }

      if (isQuote) {
        // Giữ nguyên tổng tiền bánh có sẵn (nếu là đơn gộp) + giá báo phần bánh custom
        const standardSub = existing.items
          .filter((it) => !it.isCustom)
          .reduce((sum, it) => sum + Number(it.unitPrice || 0) * Number(it.quantity || 1), 0);
        const nextSubtotal = standardSub + parsedPrice;
        const nextTotalPayNow = Math.max(
          0,
          nextSubtotal +
            Number(existing.shippingFee || 0) +
            Number(existing.codFee || 0) -
            Number(existing.discountAmount || 0)
        );
        return tx.order.update({
          where: { id },
          data: {
            status: nextStatus,
            subtotal: nextSubtotal,
            totalPayNow: nextTotalPayNow,
          },
          include: { items: true },
        });
      }

      // Từ chối đơn giỏ hàng -> hủy và hoàn kho bánh có sẵn + mở lại voucher
      const locked = await tx.order.updateMany({
        where: { id, status: { notIn: ['CANCELLED', 'COMPLETED'] } },
        data: {
          status: 'CANCELLED',
          cancelReason: adminNote || 'Cửa hàng không thể thực hiện mẫu bánh thiết kế.',
          cancelledAt: new Date(),
          revenueRecorded: false,
        },
      });
      if (locked.count === 0) {
        const err = new Error('Đơn hàng đã bị hủy hoặc hoàn tất trước đó.');
        err.statusCode = 400;
        throw err;
      }
      await adjustStandardProductStock(existing.items, +1, tx);
      await restoreOrderVoucher(existing, tx);
      return tx.order.findUnique({ where: { id }, include: { items: true } });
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

  const existingCustom = await prisma.customCakeOrder.findUnique({ where: { id } });
  if (!existingCustom) {
    const err = new Error('Không tìm thấy yêu cầu bánh thiết kế.');
    err.statusCode = 404;
    throw err;
  }
  if (!['PENDING', 'QUOTED'].includes(existingCustom.status)) {
    const err = new Error('Yêu cầu bánh thiết kế này đã được chốt hoặc hủy trước đó.');
    err.statusCode = 400;
    throw err;
  }

  const customOrder = await prisma.customCakeOrder.update({
    where: { id },
    data: {
      status: nextStatus,
      finalPrice: parsedPrice,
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

// 9. Admin xác nhận đã nhận chuyển khoản ngân hàng -> duyệt đơn để bắt đầu chuẩn bị bánh
const confirmBankTransfer = async (orderId) => {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  if (existing.paymentMethod !== 'BANK_TRANSFER') {
    const err = new Error('Chỉ có thể xác nhận chuyển khoản cho đơn thanh toán Ngân hàng.');
    err.statusCode = 400;
    throw err;
  }

  if (existing.status === 'CANCELLED' || existing.status === 'COMPLETED') {
    const err = new Error('Không thể xác nhận chuyển khoản cho đơn hàng đã hủy hoặc đã hoàn tất.');
    err.statusCode = 400;
    throw err;
  }

  if (existing.paymentStatus === 'PAID') {
    const err = new Error('Đơn hàng này đã được xác nhận chuyển khoản trước đó.');
    err.statusCode = 400;
    throw err;
  }

  const res = await prisma.order.updateMany({
    where: {
      id: orderId,
      paymentMethod: 'BANK_TRANSFER',
      paymentStatus: { not: 'PAID' },
      status: { notIn: ['CANCELLED', 'COMPLETED'] },
    },
    data: {
      paymentStatus: 'PAID',
      status: existing.status === 'PENDING_PAYMENT' || existing.status === 'PENDING' ? 'CONFIRMED' : existing.status,
      paidAt: new Date(),
    },
  });
  if (res.count === 0) {
    const err = new Error('Đơn hàng vừa được cập nhật bởi thao tác khác.');
    err.statusCode = 400;
    throw err;
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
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

// 10. Admin cập nhật trạng thái vận chuyển (PREPARING | SHIPPING | DELIVERED | COMPLETED | CANCELLED)
const updateOrderShippingStatus = async (orderId, nextStatus, cancelReason = '') => {
  const allowedStatuses = ['PREPARING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'];
  if (!allowedStatuses.includes(nextStatus)) {
    const err = new Error('Trạng thái vận chuyển không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!existing) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  if (existing.status === 'CANCELLED') {
    const err = new Error('Đơn hàng đã bị hủy, không thể chuyển sang trạng thái khác.');
    err.statusCode = 400;
    throw err;
  }

  if (existing.status === 'COMPLETED') {
    const err = new Error('Đơn hàng đã hoàn tất, không thể thay đổi trạng thái.');
    err.statusCode = 400;
    throw err;
  }

  if (nextStatus !== 'CANCELLED') {
    if (['WAITING_SHOP_CONFIRM', 'QUOTED'].includes(existing.status)) {
      const err = new Error('Đơn bánh thiết kế chưa được khách chốt báo giá nên chưa thể giao hàng.');
      err.statusCode = 400;
      throw err;
    }
    if (existing.paymentMethod === 'BANK_TRANSFER' && existing.paymentStatus !== 'PAID') {
      const err = new Error('Vui lòng xác nhận đã nhận chuyển khoản trước khi chuẩn bị/giao đơn này.');
      err.statusCode = 400;
      throw err;
    }
  }

  let order;
  if (nextStatus === 'CANCELLED') {
    const cleanReason = String(cancelReason || '').trim();
    if (!cleanReason) {
      const err = new Error('Vui lòng nhập lý do hủy đơn hàng.');
      err.statusCode = 400;
      throw err;
    }

    order = await prisma.$transaction(async (tx) => {
      const locked = await tx.order.updateMany({
        where: { id: orderId, status: { notIn: ['CANCELLED', 'COMPLETED'] } },
        data: {
          status: 'CANCELLED',
          cancelReason: cleanReason,
          cancelledAt: new Date(),
          revenueRecorded: false,
        },
      });
      if (locked.count === 0) {
        const err = new Error('Đơn hàng đã được hủy hoặc hoàn tất trước đó.');
        err.statusCode = 400;
        throw err;
      }
      await adjustStandardProductStock(existing.items, +1, tx);
      await restoreOrderVoucher(existing, tx);
      return tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    });
  } else {
    const data = { status: nextStatus };
    const isPaidBankOrder =
      existing.paymentMethod === 'BANK_TRANSFER' && existing.paymentStatus === 'PAID';
    if (nextStatus === 'SHIPPING') data.shippedAt = new Date();
    if (nextStatus === 'DELIVERED' || nextStatus === 'COMPLETED') {
      data.deliveredAt = existing.deliveredAt || new Date();
      if (isPaidBankOrder || nextStatus === 'COMPLETED') {
        data.paymentStatus = 'PAID';
        data.revenueRecorded = true;
        data.paidAt = existing.paidAt || new Date();
      }
    }

    order = await prisma.order.update({
      where: { id: orderId },
      data,
      include: { items: true },
    });
  }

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

  if (existing.paymentMethod !== 'COD') {
    const err = new Error('Chỉ áp dụng đối soát COD cho đơn thanh toán khi nhận hàng.');
    err.statusCode = 400;
    throw err;
  }

  if (existing.status === 'CANCELLED') {
    const err = new Error('Không thể đối soát COD cho đơn hàng đã hủy.');
    err.statusCode = 400;
    throw err;
  }

  if (received && !['SHIPPING', 'DELIVERED', 'COMPLETED'].includes(existing.status)) {
    const err = new Error('Chỉ có thể xác nhận thu tiền COD khi đơn đã được giao cho khách.');
    err.statusCode = 400;
    throw err;
  }

  return prisma.order.update({
    where: { id: orderId },
    data: received
      ? {
          paymentStatus: 'PAID',
          status: 'COMPLETED',
          revenueRecorded: true,
          deliveredAt: existing.deliveredAt || new Date(),
          paidAt: new Date(),
        }
      : {
          paymentStatus: 'UNPAID',
          status: existing.status === 'COMPLETED' ? 'DELIVERED' : existing.status,
          revenueRecorded: false,
          paidAt: null,
        },
    include: { items: true },
  });
};

const AREA_LABELS = {
  THU_DAU_MOT: 'Thủ Dầu Một',
  THUAN_AN: 'Thuận An',
  TAN_UYEN: 'Tân Uyên',
  CU_CHI: 'Củ Chi',
  TPHCM: 'TP.HCM',
};

// Múi giờ Việt Nam (UTC+7) cố định để biểu đồ ngày/tháng chính xác cả khi deploy trên server UTC
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const toVnDateParts = (dateInput) => {
  const d = new Date(new Date(dateInput).getTime() + VN_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    label: `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
  };
};

// 12. Thống kê doanh thu kèm dữ liệu biểu đồ (ngày, khu vực, top bánh bán chạy)
const buildRevenueCore = async () => {
  const paidOrders = await prisma.order.findMany({
    where: { revenueRecorded: true },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      items: true,
    },
    orderBy: { paidAt: 'desc' },
  });

  const now = new Date();
  const todayVn = toVnDateParts(now);

  let totalRevenue = 0;
  let todayRevenue = 0;
  let monthRevenue = 0;
  let bankRevenue = 0;
  let codRevenue = 0;

  // Chuẩn bị chuỗi 14 ngày gần nhất theo giờ Việt Nam (UTC+7)
  const dailyMap = new Map();
  for (let d = 13; d >= 0; d -= 1) {
    const dt = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
    const parts = toVnDateParts(dt);
    dailyMap.set(parts.key, {
      date: parts.key,
      label: parts.label,
      bankRevenue: 0,
      codRevenue: 0,
      totalRevenue: 0,
      orderCount: 0,
    });
  }

  const areaMap = new Map();
  const productMap = new Map();

  for (const o of paidOrders) {
    const amount = Number(o.totalPayNow || 0);
    const paidDate = o.paidAt ? new Date(o.paidAt) : new Date(o.updatedAt);
    const paidVn = toVnDateParts(paidDate);

    totalRevenue += amount;
    if (paidVn.key === todayVn.key) todayRevenue += amount;
    if (paidVn.year === todayVn.year && paidVn.month === todayVn.month) monthRevenue += amount;
    if (o.paymentMethod === 'BANK_TRANSFER') bankRevenue += amount;
    else codRevenue += amount;

    if (dailyMap.has(paidVn.key)) {
      const entry = dailyMap.get(paidVn.key);
      entry.totalRevenue += amount;
      entry.orderCount += 1;
      if (o.paymentMethod === 'BANK_TRANSFER') entry.bankRevenue += amount;
      else entry.codRevenue += amount;
    }

    const areaKey = o.deliveryArea || 'OTHER';
    if (!areaMap.has(areaKey)) {
      areaMap.set(areaKey, {
        area: areaKey,
        label: AREA_LABELS[areaKey] || areaKey,
        revenue: 0,
        orderCount: 0,
      });
    }
    const aEntry = areaMap.get(areaKey);
    aEntry.revenue += amount;
    aEntry.orderCount += 1;

    for (const item of o.items || []) {
      const pName = item.productName || 'Bánh kem LH Bakery';
      const itemRev = Number(item.unitPrice || 0) * Math.max(1, Number(item.quantity || 1));
      if (!productMap.has(pName)) {
        productMap.set(pName, { name: pName, revenue: 0, quantity: 0 });
      }
      const pEntry = productMap.get(pName);
      pEntry.revenue += itemRev;
      pEntry.quantity += Math.max(1, Number(item.quantity || 1));
    }
  }

  const dailySeries = Array.from(dailyMap.values());
  const areaStats = Array.from(areaMap.values()).sort((a, b) => b.revenue - a.revenue);
  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return {
    totalRevenue,
    todayRevenue,
    monthRevenue,
    bankRevenue,
    codRevenue,
    totalPaidOrders: paidOrders.length,
    dailySeries,
    areaStats,
    topProducts,
    orders: paidOrders,
  };
};

const getRevenueStats = async () => buildRevenueCore();

// Tính toán dự đoán xu hướng tháng tới theo yêu cầu khi Admin bấm nút
const getRevenueForecast = async () => {
  const [
    core,
    totalOrdersCount,
    cancelledOrdersCount,
    customOrdersCount,
    reviewAgg,
    pendingReviewsCount,
    catalogProducts,
  ] = await Promise.all([
    buildRevenueCore(),
    prisma.order.count(),
    prisma.order.count({ where: { status: 'CANCELLED' } }),
    prisma.customCakeOrder.count(),
    prisma.review.aggregate({
      where: { status: 'APPROVED' },
      _avg: { rating: true },
      _count: { id: true },
    }),
    prisma.review.count({ where: { status: 'PENDING_REVIEW' } }),
    getAllProducts().catch(() => []),
  ]);

  const totalCatalogCount = catalogProducts.length;
  const outOfStockCount = catalogProducts.filter(
    (p) => Number(p.stock || 0) <= 0 || p.isOutOfStock
  ).length;

  return generateNextMonthForecast({
    paidOrders: core.orders,
    dailySeries: core.dailySeries,
    areaStats: core.areaStats,
    topProducts: core.topProducts,
    totalRevenue: core.totalRevenue,
    bankRevenue: core.bankRevenue,
    codRevenue: core.codRevenue,
    cancelledOrdersCount,
    totalOrdersCount,
    customOrdersCount,
    outOfStockCount,
    totalCatalogCount,
    avgRating: Number(reviewAgg?._avg?.rating || 4.6),
    approvedReviewsCount: Number(reviewAgg?._count?.id || 0),
    pendingReviewsCount,
  });
};

// 13. Danh sách Comment Cần Duyệt & Comment Chưa Trả Lời (mới nhất xếp trước)
const getModerationReviews = async () => {
  const [rawPending, unrepliedIdRows] = await Promise.all([
    prisma.review.findMany({
      where: { status: 'PENDING_REVIEW' },
      include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.$queryRaw`
      SELECT "id"
      FROM "Review"
      WHERE "status" = 'APPROVED'
        AND ("adminReply" IS NULL OR TRIM("adminReply") = '')
      ORDER BY "createdAt" DESC
      LIMIT 80
    `,
  ]);

  const unrepliedIds = unrepliedIdRows.map((r) => r.id).filter(Boolean);
  const rawUnreplied =
    unrepliedIds.length > 0
      ? await prisma.review.findMany({
          where: { id: { in: unrepliedIds } },
          include: { user: { select: { id: true, fullName: true, email: true, avatarUrl: true } } },
          orderBy: { createdAt: 'desc' },
        })
      : [];

  const [pendingReviews, latestReviews] = await Promise.all([
    attachReviewAdminMeta(rawPending),
    attachReviewAdminMeta(rawUnreplied),
  ]);

  return {
    pendingCount: pendingReviews.length,
    pendingReviews,
    approvedReviews: latestReviews.slice(0, 30),
    latestReviews,
  };
};

const toggleReviewLike = async (reviewId, liked) => {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }

  const [enriched] = await attachReviewAdminMeta([existing]);
  const nextLiked = typeof liked === 'boolean' ? liked : !Boolean(enriched?.adminLiked);

  await prisma.$executeRaw`
    UPDATE "Review"
    SET "adminLiked" = ${nextLiked}, "updatedAt" = NOW()
    WHERE "id" = ${reviewId}
  `;

  return { id: reviewId, adminLiked: nextLiked };
};

const replyToReview = async (reviewId, replyContent) => {
  const cleanReply = String(replyContent || '').trim();
  if (!cleanReply) {
    const err = new Error('Vui lòng nhập nội dung phản hồi cho khách hàng.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }

  const repliedAt = new Date();
  await prisma.$executeRaw`
    UPDATE "Review"
    SET "adminReply" = ${cleanReply}, "adminRepliedAt" = ${repliedAt}, "updatedAt" = NOW()
    WHERE "id" = ${reviewId}
  `;

  if (!existing.isSimulated) {
    await prisma.notification.create({
      data: {
        userId: existing.userId,
        type: 'SYSTEM',
        orderId: existing.id,
        title: 'LH Bakery đã phản hồi bình luận của bạn',
        message: `Shop phản hồi đánh giá tại "${existing.productName}": "${cleanReply.slice(0, 120)}"`,
      },
    });
  }

  return {
    id: reviewId,
    adminReply: cleanReply,
    adminRepliedAt: repliedAt,
  };
};

const deleteReviewReply = async (reviewId) => {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }

  await prisma.$executeRaw`
    UPDATE "Review"
    SET "adminReply" = NULL, "adminRepliedAt" = NULL, "updatedAt" = NOW()
    WHERE "id" = ${reviewId}
  `;

  return {
    id: reviewId,
    adminReply: null,
    adminRepliedAt: null,
  };
};

const approveReview = async (reviewId) => {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }

  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: { status: 'APPROVED' },
    include: { user: { select: { id: true, fullName: true, email: true } } },
  });

  if (!existing.isSimulated) {
    await prisma.notification.create({
      data: {
        userId: existing.userId,
        type: 'SYSTEM',
        orderId: existing.id,
        title: 'Bình luận của bạn đã được duyệt',
        message: `Bình luận tại "${existing.productName}" đã được quản trị viên duyệt hiển thị.`,
      },
    });
  }

  return updated;
};

const deleteReviewByAdmin = async (reviewId) => {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) {
    const err = new Error('Không tìm thấy bình luận.');
    err.statusCode = 404;
    throw err;
  }
  await prisma.review.delete({ where: { id: reviewId } });
  return { id: reviewId };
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
  getRevenueForecast,
  getModerationReviews,
  toggleReviewLike,
  replyToReview,
  deleteReviewReply,
  approveReview,
  deleteReviewByAdmin,
};