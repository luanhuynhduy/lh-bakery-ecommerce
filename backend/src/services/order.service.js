const prisma = require('../config/database');

const FREE_SHIP_AREAS = ['THU_DAU_MOT', 'THUAN_AN', 'TAN_UYEN', 'CU_CHI'];
const TPHCM_SHIP_FEE = 30000;
const COD_FEE = 15000;

const generateOrderCode = () => {
  const now = new Date();
  const ymd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `LH${ymd}${rand}`;
};

const notifyAllAdmins = async ({ type, orderId, title, message }) => {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN' },
    select: { id: true },
  });
  if (!admins.length) return;

  await prisma.notification.createMany({
    data: admins.map((ad) => ({
      userId: ad.id,
      type,
      orderId,
      title,
      message,
    })),
  });
};

const createOrder = async ({
  userId,
  recipientName,
  recipientPhone,
  deliveryArea,
  deliveryAddress,
  deliveryNote,
  paymentMethod,
  items,
  voucherId,
}) => {
  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('Giỏ bánh đang trống.');
    err.statusCode = 400;
    throw err;
  }

  // Kiểm tra khu vực giao hàng
  let shippingFee = 0;
  if (FREE_SHIP_AREAS.includes(deliveryArea)) {
    shippingFee = 0;
  } else if (deliveryArea === 'TPHCM') {
    shippingFee = TPHCM_SHIP_FEE;
  } else {
    const err = new Error(
      'Rất tiếc! LH Bakery không nhận đơn ở khu vực quá xa vì bánh kem có thể bị hư hại trong quá trình vận chuyển.'
    );
    err.statusCode = 400;
    throw err;
  }

  const standardItems = items.filter((i) => !i.isCustom);
  const customItems = items.filter((i) => i.isCustom);
  const hasStandard = standardItems.length > 0;
  const hasCustom = customItems.length > 0;

  const subtotal = standardItems.reduce(
    (sum, i) => sum + Math.max(0, Number(i.priceNumber || 0)) * Math.max(1, Number(i.quantity || 1)),
    0
  );

  // Chỉ tính phí ship và phí COD cho phần bánh có giá thanh toán ngay
  const finalPaymentMethod = hasStandard
    ? paymentMethod === 'BANK_TRANSFER'
      ? 'BANK_TRANSFER'
      : 'COD'
    : 'WAIT_CONFIRM';

  const appliedShippingFee = hasStandard ? shippingFee : 0;
  const appliedCodFee = hasStandard && finalPaymentMethod === 'COD' ? COD_FEE : 0;

  // Kiểm tra & áp dụng Voucher (nếu có)
  let appliedVoucher = null;
  let discountAmount = 0;

  if (voucherId && hasStandard && subtotal > 0) {
    appliedVoucher = await prisma.voucher.findFirst({
      where: {
        id: voucherId,
        userId,
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
    });

    if (!appliedVoucher) {
      const err = new Error('Voucher không hợp lệ, đã sử dụng hoặc đã hết hạn.');
      err.statusCode = 400;
      throw err;
    }

    if (appliedVoucher.discountType === 'FREESHIP') {
      discountAmount = appliedShippingFee;
    } else {
      discountAmount = Math.min(subtotal, Number(appliedVoucher.discountValue || 0));
    }

    // Khóa voucher ngay để tránh áp dụng trùng 2 lần
    const marked = await prisma.voucher.updateMany({
      where: { id: appliedVoucher.id, userId, isUsed: false },
      data: { isUsed: true },
    });

    if (marked.count === 0) {
      const err = new Error('Voucher này vừa được sử dụng.');
      err.statusCode = 400;
      throw err;
    }
  }

  const totalPayNow = hasStandard
    ? Math.max(0, subtotal + appliedShippingFee + appliedCodFee - discountAmount)
    : 0;

  // Tách trạng thái đơn hàng & trạng thái thanh toán theo phương thức
  let orderStatus = 'PENDING';
  let paymentStatus = 'UNPAID';

  if (hasCustom && !hasStandard) {
    orderStatus = 'WAITING_SHOP_CONFIRM';
    paymentStatus = 'UNPAID';
  } else if (finalPaymentMethod === 'BANK_TRANSFER') {
    orderStatus = 'PENDING_PAYMENT';
    paymentStatus = 'PENDING_VERIFY';
  }

  const orderCode = generateOrderCode();

  const order = await prisma.order.create({
    data: {
      orderCode,
      userId,
      recipientName: String(recipientName).trim(),
      recipientPhone: String(recipientPhone).trim(),
      deliveryArea,
      deliveryAddress: String(deliveryAddress).trim(),
      deliveryNote: deliveryNote ? String(deliveryNote).trim() : null,
      paymentMethod: finalPaymentMethod,
      paymentStatus,
      revenueRecorded: false,
      subtotal,
      shippingFee: appliedShippingFee,
      codFee: appliedCodFee,
      voucherCode: appliedVoucher?.code || null,
      discountAmount,
      totalPayNow,
      hasCustomItems: hasCustom,
      status: orderStatus,
      items: {
        create: items.map((item) => ({
          productId: item.isCustom ? null : item.id ? String(item.id) : null,
          productName: String(item.name || 'Bánh kem LH Bakery'),
          productImg: item.image || null,
          isCustom: Boolean(item.isCustom),
          unitPrice: Math.max(0, Number(item.priceNumber || 0)),
          quantity: Math.max(1, Number(item.quantity || 1)),
          customSpecs: item.customSpecs || undefined,
        })),
      },
    },
    include: { items: true },
  });

  // 1. Tạo thông báo cho Khách hàng
  let notifTitle = `Đặt hàng thành công #${orderCode}`;
  let notifMsg = `Đơn bánh #${orderCode} (COD ${totalPayNow.toLocaleString('vi-VN')} ₫) đã được ghi nhận và đang chờ cửa hàng xử lý.`;

  if (hasCustom && !hasStandard) {
    notifTitle = `Đã gửi yêu cầu bánh thiết kế #${orderCode}`;
    notifMsg = `Yêu cầu bánh custom #${orderCode} đang chờ chủ shop LH Bakery phản hồi và xác nhận giá chính thức.`;
  } else if (finalPaymentMethod === 'BANK_TRANSFER') {
    notifTitle = `Đang chờ duyệt chuyển khoản #${orderCode}`;
    notifMsg = `LH Bakery đã ghi nhận yêu cầu chuyển khoản ${totalPayNow.toLocaleString('vi-VN')} ₫ cho đơn #${orderCode}. Đơn đang ở trạng thái chờ Admin xác nhận.`;
  } else if (hasCustom && hasStandard) {
    notifTitle = `Đã tạo đơn #${orderCode} (kèm bánh custom)`;
    notifMsg = `Phần bánh có giá (${totalPayNow.toLocaleString('vi-VN')} ₫) đã được ghi nhận. Riêng phần bánh thiết kế đang chờ chủ shop phản hồi.`;
  }

  const notification = await prisma.notification.create({
    data: {
      userId,
      title: notifTitle,
      message: notifMsg,
      type: hasCustom ? 'CUSTOM_REPLY' : 'ORDER',
      orderId: order.id,
    },
  });

  // 2. Tạo thông báo tự động cho toàn bộ Admin
  if (finalPaymentMethod === 'BANK_TRANSFER') {
    await notifyAllAdmins({
      type: 'ADMIN_BANK_TRANSFER',
      orderId: order.id,
      title: `Khách đã chuyển khoản đơn #${orderCode}`,
      message: `${order.recipientName} (${order.recipientPhone}) báo đã chuyển khoản ${totalPayNow.toLocaleString('vi-VN')} ₫. Vui lòng kiểm tra tài khoản ngân hàng và xác nhận thanh toán.`,
    });
  } else if (finalPaymentMethod === 'COD') {
    await notifyAllAdmins({
      type: 'ADMIN_NEW_COD',
      orderId: order.id,
      title: `Đơn hàng COD mới #${orderCode}`,
      message: `${order.recipientName} đặt đơn COD trị giá ${totalPayNow.toLocaleString('vi-VN')} ₫. Vui lòng chuẩn bị bánh và cập nhật trạng thái giao hàng.`,
    });
  } else if (hasCustom) {
    await notifyAllAdmins({
      type: 'ADMIN_CUSTOM_ORDER',
      orderId: order.id,
      title: `Đơn bánh thiết kế mới #${orderCode}`,
      message: `${order.recipientName} vừa gửi yêu cầu bánh thiết kế trong giỏ hàng. Vui lòng vào trang Quản trị để báo giá.`,
    });
  }

  return { order, notification };
};

const getMyOrders = async (userId) => {
  return prisma.order.findMany({
    where: { userId },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
  });
};

// Tự động trừ tồn kho các mẫu bánh có sẵn khi đơn được nhận
const deductStandardProductStock = async (items = []) => {
  for (const item of items) {
    if (item.isCustom) continue;
    const qty = Math.max(1, Number(item.quantity || 1));

    let product = null;
    if (item.productId) {
      product = await prisma.product.findUnique({ where: { id: item.productId } });
    }
    if (!product && item.productName) {
      product = await prisma.product.findFirst({ where: { name: item.productName } });
    }

    if (product) {
      const nextStock = Math.max(0, Number(product.stock ?? 0) - qty);
      await prisma.product.update({
        where: { id: product.id },
        data: { stock: nextStock, isOutOfStock: nextStock <= 0 },
      });
    } else if (item.productId) {
      // Nếu bánh lấy từ nguồn crawl chưa có bản ghi trong bảng Product
      const nextStock = Math.max(0, 10 - qty);
      await prisma.product.create({
        data: {
          id: item.productId,
          name: item.productName || 'Bánh kem LH Bakery',
          priceNumber: Number(item.unitPrice || 0),
          priceText: `${Number(item.unitPrice || 0).toLocaleString('vi-VN')} ₫`,
          stock: nextStock,
          isOutOfStock: nextStock <= 0,
          image: item.productImg || '',
          isDeleted: false,
        },
      });
    }
  }
};

const customerConfirmReceived = async (userId, orderId) => {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: { items: true },
  });

  if (!order) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  if (order.status !== 'SHIPPING' && order.status !== 'DELIVERED') {
    const err = new Error('Đơn hàng hiện chưa ở trạng thái đang giao để xác nhận nhận hàng.');
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      revenueRecorded: true, // Cả COD và Chuyển khoản đều cộng doanh thu khi khách nhận hàng
      paidAt: order.paidAt || now,
      deliveredAt: now,
    },
    include: { items: true },
  });

  // Trừ số lượng tồn kho cho các bánh có sẵn trong đơn
  await deductStandardProductStock(updated.items);

  await notifyAllAdmins({
    type: 'ADMIN_ORDER_COMPLETED',
    orderId: order.id,
    title: `Khách đã nhận đơn #${order.orderCode}`,
    message: `Khách ${order.recipientName} đã nhận hàng (${
      order.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'COD'
    }). Doanh thu +${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫ và tồn kho đã được cập nhật.`,
  });

  return updated;
};

const customerCancelOrder = async (userId, orderId, reason) => {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    const err = new Error('Vui lòng nhập lý do hủy đơn hàng.');
    err.statusCode = 400;
    throw err;
  }

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
  });

  if (!order) {
    const err = new Error('Không tìm thấy đơn hàng.');
    err.statusCode = 404;
    throw err;
  }

  if (['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(order.status)) {
    const err = new Error('Đơn hàng này không thể hủy ở trạng thái hiện tại.');
    err.statusCode = 400;
    throw err;
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'CANCELLED',
      cancelReason: cleanReason,
      cancelledAt: new Date(),
      revenueRecorded: false,
    },
    include: { items: true },
  });

  const isBankTransfer = order.paymentMethod === 'BANK_TRANSFER';

  // 1. Gửi thông báo cho Admin kèm lý do khách hủy
  await notifyAllAdmins({
    type: 'ADMIN_ORDER_CANCELLED',
    orderId: order.id,
    title: `Khách đã hủy đơn #${order.orderCode}`,
    message: `Khách ${order.recipientName} (${order.recipientPhone}) đã hủy đơn${
      isBankTransfer ? ' (Đơn chuyển khoản — cần hoàn tiền)' : ''
    }. Lý do: "${cleanReason}"`,
  });

  // 2. Thông báo cho khách (nếu chuyển khoản thì báo hoàn tiền 5–10 phút)
  const customerNotification = await prisma.notification.create({
    data: {
      userId,
      type: 'ORDER_CANCELLED',
      orderId: order.id,
      title: `Đã hủy đơn hàng #${order.orderCode}`,
      message: isBankTransfer
        ? `Đơn hàng #${order.orderCode} đã được hủy thành công (Lý do: ${cleanReason}). Số tiền ${Number(
            order.totalPayNow || 0
          ).toLocaleString('vi-VN')} ₫ sẽ được hoàn lại vào tài khoản ngân hàng của bạn trong khoảng 5–10 phút.`
        : `Đơn hàng #${order.orderCode} đã được hủy thành công. Lý do: ${cleanReason}`,
    },
  });

  return { order: updated, notification: customerNotification };
};

const resolveCustomerTier = (totalOrders) => {
  if (totalOrders > 20) {
    return {
      key: 'GOLD',
      label: 'Khách hàng Vàng',
      nextTierLabel: null,
      ordersToNext: 0,
      targetOrders: 21,
    };
  }
  if (totalOrders > 10) {
    return {
      key: 'SILVER',
      label: 'Khách hàng Bạc',
      nextTierLabel: 'Khách hàng Vàng',
      ordersToNext: 21 - totalOrders,
      targetOrders: 21,
    };
  }
  if (totalOrders > 5) {
    return {
      key: 'BRONZE',
      label: 'Khách hàng Đồng',
      nextTierLabel: 'Khách hàng Bạc',
      ordersToNext: 11 - totalOrders,
      targetOrders: 11,
    };
  }
  if (totalOrders >= 1) {
    return {
      key: 'POTENTIAL',
      label: 'Khách hàng tiềm năng',
      nextTierLabel: 'Khách hàng Đồng',
      ordersToNext: 6 - totalOrders,
      targetOrders: 6,
    };
  }
  return {
    key: 'NEW',
    label: 'Khách hàng mới',
    nextTierLabel: 'Khách hàng tiềm năng',
    ordersToNext: 1,
    targetOrders: 1,
  };
};

const getAccountSummary = async (userId) => {
  const [userRecord, orders, customOrders, vouchers] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { loyaltyPoints: true },
    }),
    prisma.order.findMany({
      where: { userId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.customCakeOrder.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.voucher.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const validOrders = orders.filter((o) => o.status !== 'CANCELLED');
  const validCustomOrders = customOrders.filter((c) => c.status !== 'CANCELLED');

  const totalOrders = validOrders.length + validCustomOrders.length;

  const regularSpent = validOrders.reduce((sum, o) => sum + (Number(o.totalPayNow) || 0), 0);
  const customSpent = validCustomOrders.reduce((sum, c) => sum + (Number(c.desiredPrice) || 0), 0);
  const totalSpent = regularSpent + customSpent;

  const tier = resolveCustomerTier(totalOrders);

  return {
    stats: {
      totalOrders,
      regularOrdersCount: validOrders.length,
      customOrdersCount: validCustomOrders.length,
      totalSpent,
      tier,
      loyaltyPoints: userRecord?.loyaltyPoints ?? 0,
    },
    orders,
    customOrders,
    vouchers,
  };
};

const generateLoyaltyVoucherCode = () => {
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `LHPT${rand}`;
};

// Khách đánh giá đơn đã nhận -> +1 điểm tích lũy (chỉ 1 lần / đơn)
const submitOrderReview = async (userId, orderId, { rating, comment }) => {
  const cleanRating = Math.min(5, Math.max(1, Number(rating || 5)));
  const cleanComment = String(comment || '').trim();

  if (!cleanComment) {
    const err = new Error('Vui lòng nhập nội dung bình luận đánh giá.');
    err.statusCode = 400;
    throw err;
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: { id: orderId, userId },
    });

    if (!existing) {
      const err = new Error('Không tìm thấy đơn hàng.');
      err.statusCode = 404;
      throw err;
    }

    if (existing.status !== 'COMPLETED') {
      const err = new Error('Chỉ có thể đánh giá sau khi bạn đã xác nhận nhận hàng.');
      err.statusCode = 400;
      throw err;
    }

    if (existing.isReviewed) {
      const err = new Error('Đơn hàng này đã được đánh giá và tích điểm trước đó.');
      err.statusCode = 400;
      throw err;
    }

    const updated = await tx.order.updateMany({
      where: { id: orderId, userId, status: 'COMPLETED', isReviewed: false },
      data: {
        isReviewed: true,
        reviewRating: cleanRating,
        reviewComment: cleanComment,
        reviewedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      const err = new Error('Đơn hàng này đã được đánh giá trước đó.');
      err.statusCode = 400;
      throw err;
    }

    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: { loyaltyPoints: { increment: 1 } },
      select: { loyaltyPoints: true },
    });

    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    return {
      order,
      loyaltyPoints: updatedUser.loyaltyPoints,
    };
  });
};

// Đổi 5 điểm tích lũy lấy Voucher ngẫu nhiên (10k: 95%, còn lại 5% chia cho 20k, 50k, Freeship)
const redeemLoyaltyPoints = async (userId) => {
  const REQUIRED_POINTS = 5;

  return prisma.$transaction(async (tx) => {
    const deducted = await tx.user.updateMany({
      where: { id: userId, loyaltyPoints: { gte: REQUIRED_POINTS } },
      data: { loyaltyPoints: { decrement: REQUIRED_POINTS } },
    });

    if (deducted.count === 0) {
      const err = new Error(`Bạn cần tối thiểu ${REQUIRED_POINTS} điểm tích lũy để đổi voucher.`);
      err.statusCode = 400;
      throw err;
    }

    const roll = Math.random() * 100;
    let reward;
    if (roll < 95) {
      reward = {
        title: 'Voucher giảm 10.000 ₫ (Đổi điểm tích lũy)',
        discountType: 'FIXED',
        discountValue: 10000,
      };
    } else if (roll < 97) {
      reward = {
        title: 'Voucher giảm 20.000 ₫ (Đổi điểm tích lũy)',
        discountType: 'FIXED',
        discountValue: 20000,
      };
    } else if (roll < 98.5) {
      reward = {
        title: 'Voucher giảm 50.000 ₫ (Đổi điểm tích lũy)',
        discountType: 'FIXED',
        discountValue: 50000,
      };
    } else {
      reward = {
        title: 'Voucher Miễn phí vận chuyển (Đổi điểm tích lũy)',
        discountType: 'FREESHIP',
        discountValue: 0,
      };
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    const voucher = await tx.voucher.create({
      data: {
        code: generateLoyaltyVoucherCode(),
        userId,
        title: reward.title,
        discountType: reward.discountType,
        discountValue: reward.discountValue,
        source: 'LOYALTY_REDEEM',
        expiresAt,
      },
    });

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { loyaltyPoints: true },
    });

    return {
      voucher,
      loyaltyPoints: user?.loyaltyPoints ?? 0,
    };
  });
};

module.exports = {
  notifyAllAdmins,
  createOrder,
  getMyOrders,
  customerConfirmReceived,
  customerCancelOrder,
  submitOrderReview,
  redeemLoyaltyPoints,
  getAccountSummary,
};