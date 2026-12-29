const crypto = require('crypto');
const prisma = require('../config/database');
const {
  notifyAllAdmins,
  adjustStandardProductStock,
  restoreOrderVoucher,
  computeVoucherDiscount,
} = require('./order.service');
const siteConfigService = require('./siteConfig.service');

const FREE_SHIP_AREAS = ['THU_DAU_MOT', 'THUAN_AN', 'TAN_UYEN', 'CU_CHI'];
const TPHCM_SHIP_FEE = 30000;
const COD_FEE = 15000;

const generateCustomOrderCode = () => {
  const now = new Date();
  const ymd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `LHC${ymd}${rand}`;
};

const validateDeliveryArea = (deliveryArea) => {
  if (FREE_SHIP_AREAS.includes(deliveryArea)) {
    return { area: deliveryArea, shippingFee: 0 };
  }
  if (deliveryArea === 'TPHCM') {
    return { area: 'TPHCM', shippingFee: TPHCM_SHIP_FEE };
  }
  const err = new Error(
    'Rất tiếc! LH Bakery chỉ hỗ trợ giao lạnh tại Thủ Dầu Một, Thuận An, Tân Uyên, Củ Chi (miễn phí) và TP.HCM (30.000 ₫).'
  );
  err.statusCode = 400;
  throw err;
};

const createCustomCakeOrder = async ({
  userId,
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
}) => {
  const numericPrice = Number(desiredPrice);
  if (!Number.isFinite(numericPrice) || numericPrice < 300000 || numericPrice > 500000000) {
    const err = new Error('Mức giá mong muốn cho bánh thiết kế phải từ 300.000 ₫ đến 500.000.000 ₫.');
    err.statusCode = 400;
    throw err;
  }

  if (referenceImage && String(referenceImage).length > 4 * 1024 * 1024) {
    const err = new Error('Ảnh mẫu tham khảo quá lớn (vui lòng chọn ảnh gọn hơn).');
    err.statusCode = 400;
    throw err;
  }

  const created = await prisma.customCakeOrder.create({
    data: {
      userId,
      referenceImage: referenceImage || null,
      size: String(size || '').trim(),
      cakeType: String(cakeType || '').trim(),
      color: String(color || '').trim(),
      inscription: inscription ? String(inscription).trim() : null,
      otherNotes: otherNotes ? String(otherNotes).trim() : null,
      desiredPrice: Math.round(numericPrice),
      recipientName: String(recipientName || '').trim(),
      recipientPhone: String(recipientPhone || '').trim(),
      deliveryAddress: String(deliveryAddress || '').trim(),
      deliveryTime: deliveryTime ? String(deliveryTime).trim() : null,
    },
  });

  await notifyAllAdmins({
    type: 'ADMIN_CUSTOM_ORDER',
    orderId: created.id,
    title: `Yêu cầu bánh thiết kế mới (${created.cakeType})`,
    message: `Khách ${created.recipientName || 'LH Bakery'} vừa gửi mẫu bánh ${created.cakeType} (${created.size}) với giá mong muốn ${Number(created.desiredPrice).toLocaleString('vi-VN')} ₫.`,
  });

  return created;
};

const getMyCustomCakeOrders = async (userId) => {
  return prisma.customCakeOrder.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
};

const respondToQuote = async (
  userId,
  id,
  action,
  { paymentMethod, deliveryArea, deliveryAddress, recipientName, recipientPhone } = {}
) => {
  const isAccept = action === 'ACCEPT';

  const customOrder = await prisma.customCakeOrder.findFirst({
    where: { id, userId },
  });

  if (customOrder) {
    if (customOrder.status !== 'QUOTED') {
      const err = new Error('Báo giá cho mẫu bánh này đã được xử lý trước đó.');
      err.statusCode = 400;
      throw err;
    }

    if (!isAccept) {
      const res = await prisma.customCakeOrder.updateMany({
        where: { id: customOrder.id, userId, status: 'QUOTED' },
        data: { status: 'CANCELLED' },
      });
      if (res.count === 0) {
        const err = new Error('Báo giá cho mẫu bánh này đã được xử lý trước đó.');
        err.statusCode = 400;
        throw err;
      }
      const updated = await prisma.customCakeOrder.findUnique({ where: { id: customOrder.id } });
      await notifyAllAdmins({
        type: 'ADMIN_ORDER_CANCELLED',
        orderId: customOrder.id,
        title: `Khách từ chối báo giá (${customOrder.cakeType})`,
        message: `Khách ${customOrder.recipientName || 'đặt bánh custom'} đã từ chối báo giá ${Number(customOrder.finalPrice || customOrder.desiredPrice || 0).toLocaleString('vi-VN')} ₫.`,
      });
      return { order: updated, linkedOrder: null };
    }

    const { area: finalArea, shippingFee } = validateDeliveryArea(deliveryArea);
    const finalPaymentMethod = paymentMethod === 'COD' ? 'COD' : 'BANK_TRANSFER';
    const codFee = finalPaymentMethod === 'COD' ? COD_FEE : 0;
    const cakeSubtotal = Math.max(
      300000,
      Math.round(Number(customOrder.finalPrice || customOrder.desiredPrice || 300000))
    );
    const totalPayNow = cakeSubtotal + shippingFee + codFee;
    const finalName = String(recipientName || customOrder.recipientName || 'Khách hàng').trim();
    const finalPhone = String(recipientPhone || customOrder.recipientPhone || '').trim();
    const finalAddress = String(
      deliveryAddress || customOrder.deliveryAddress || 'Liên hệ xác nhận địa chỉ giao bánh'
    ).trim();

    const orderCode = generateCustomOrderCode();

    const { updatedCustom, linkedOrder } = await prisma.$transaction(async (tx) => {
      const locked = await tx.customCakeOrder.updateMany({
        where: { id: customOrder.id, userId, status: 'QUOTED' },
        data: {
          status: 'CONFIRMED',
          recipientName: finalName,
          recipientPhone: finalPhone,
          deliveryAddress: finalAddress,
        },
      });
      if (locked.count === 0) {
        const err = new Error('Báo giá cho mẫu bánh này đã được xử lý trước đó.');
        err.statusCode = 400;
        throw err;
      }
      const upd = await tx.customCakeOrder.findUnique({ where: { id: customOrder.id } });

      const createdOrder = await tx.order.create({
        data: {
          orderCode,
          userId,
          recipientName: finalName,
          recipientPhone: finalPhone || 'Chưa cung cấp',
          deliveryArea: finalArea,
          deliveryAddress: finalAddress,
          paymentMethod: finalPaymentMethod,
          paymentStatus: finalPaymentMethod === 'BANK_TRANSFER' ? 'PENDING_VERIFY' : 'UNPAID',
          revenueRecorded: false,
          subtotal: cakeSubtotal,
          shippingFee,
          codFee,
          discountAmount: 0,
          totalPayNow,
          hasCustomItems: true,
          status: finalPaymentMethod === 'BANK_TRANSFER' ? 'PENDING_PAYMENT' : 'CONFIRMED',
          items: {
            create: [
              {
                productId: null,
                productName: `Bánh thiết kế: ${customOrder.cakeType} (${customOrder.size})`,
                productImg: customOrder.referenceImage || null,
                isCustom: true,
                unitPrice: cakeSubtotal,
                quantity: 1,
                customSpecs: {
                  size: customOrder.size,
                  cakeType: customOrder.cakeType,
                  color: customOrder.color,
                  inscription: customOrder.inscription || 'Không ghi chữ',
                  otherNotes: customOrder.otherNotes || 'Không có',
                  customCakeOrderId: customOrder.id,
                },
              },
            ],
          },
        },
        include: { items: true },
      });

      return { updatedCustom: upd, linkedOrder: createdOrder };
    });

    await notifyAllAdmins({
      type: finalPaymentMethod === 'BANK_TRANSFER' ? 'ADMIN_BANK_TRANSFER' : 'ADMIN_NEW_COD',
      orderId: linkedOrder.id,
      title: `Khách đã chốt đơn bánh Custom #${orderCode}`,
      message: `${finalName} đã đồng ý báo giá ${totalPayNow.toLocaleString('vi-VN')} ₫ (${
        finalPaymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản — chờ duyệt' : 'COD'
      }).`,
    });

    return { order: updatedCustom, linkedOrder };
  }

  // Trường hợp đơn bánh Custom xuất phát từ Giỏ hàng (bảng Order)
  const cartOrder = await prisma.order.findFirst({
    where: { id, userId, hasCustomItems: true },
    include: { items: true },
  });

  if (!cartOrder) {
    const err = new Error('Không tìm thấy yêu cầu báo giá bánh thiết kế.');
    err.statusCode = 404;
    throw err;
  }

  if (cartOrder.status !== 'QUOTED') {
    const err = new Error('Báo giá cho đơn hàng này đã được xử lý trước đó.');
    err.statusCode = 400;
    throw err;
  }

  if (!isAccept) {
    const cancelled = await prisma.$transaction(async (tx) => {
      const locked = await tx.order.updateMany({
        where: { id: cartOrder.id, userId, status: 'QUOTED' },
        data: {
          status: 'CANCELLED',
          cancelReason: 'Khách hàng từ chối báo giá bánh thiết kế.',
          cancelledAt: new Date(),
          revenueRecorded: false,
        },
      });
      if (locked.count === 0) {
        const err = new Error('Báo giá cho đơn hàng này đã được xử lý trước đó.');
        err.statusCode = 400;
        throw err;
      }
      // Hoàn tồn kho sản phẩm có sẵn (nếu đơn gộp) & mở lại voucher
      await adjustStandardProductStock(cartOrder.items, +1, tx);
      await restoreOrderVoucher(cartOrder, tx);
      return tx.order.findUnique({ where: { id: cartOrder.id }, include: { items: true } });
    });

    await notifyAllAdmins({
      type: 'ADMIN_ORDER_CANCELLED',
      orderId: cartOrder.id,
      title: `Khách từ chối báo giá đơn #${cartOrder.orderCode}`,
      message: `Khách ${cartOrder.recipientName} đã từ chối báo giá đơn bánh thiết kế.`,
    });
    return { order: cancelled, linkedOrder: cancelled };
  }

  const areaCandidate = deliveryArea || cartOrder.deliveryArea;
  const { area: finalArea, shippingFee } = validateDeliveryArea(areaCandidate);
  const finalPaymentMethod = paymentMethod === 'COD' ? 'COD' : 'BANK_TRANSFER';
  const codFee = finalPaymentMethod === 'COD' ? COD_FEE : 0;
  const quotedSubtotal = Math.max(0, Number(cartOrder.subtotal || cartOrder.totalPayNow || 0));

  const updatedOrder = await prisma.$transaction(async (tx) => {
    // Tính lại mức giảm voucher nếu khách đổi khu vực giao hàng (tránh FREESHIP trên 0đ)
    let recomputedDiscount = Number(cartOrder.discountAmount || 0);
    if (cartOrder.voucherCode) {
      const usedVoucher = await tx.voucher.findFirst({
        where: { code: cartOrder.voucherCode, userId },
      });
      if (usedVoucher) {
        const [enriched] = await siteConfigService.attachVoucherExtraMeta([usedVoucher]);
        if (enriched.discountType === 'FREESHIP' && shippingFee === 0) {
          await restoreOrderVoucher(cartOrder, tx);
          recomputedDiscount = 0;
        } else {
          recomputedDiscount = computeVoucherDiscount(enriched, quotedSubtotal, shippingFee);
        }
      }
    }

    const totalPayNow = Math.max(0, quotedSubtotal + shippingFee + codFee - recomputedDiscount);
    const locked = await tx.order.updateMany({
      where: { id: cartOrder.id, userId, status: 'QUOTED' },
      data: {
        recipientName: String(recipientName || cartOrder.recipientName).trim(),
        recipientPhone: String(recipientPhone || cartOrder.recipientPhone).trim(),
        deliveryArea: finalArea,
        deliveryAddress: String(deliveryAddress || cartOrder.deliveryAddress).trim(),
        paymentMethod: finalPaymentMethod,
        paymentStatus: finalPaymentMethod === 'BANK_TRANSFER' ? 'PENDING_VERIFY' : 'UNPAID',
        shippingFee,
        codFee,
        subtotal: quotedSubtotal,
        discountAmount: recomputedDiscount,
        voucherCode: recomputedDiscount === 0 && cartOrder.voucherCode ? null : cartOrder.voucherCode,
        totalPayNow,
        status: finalPaymentMethod === 'BANK_TRANSFER' ? 'PENDING_PAYMENT' : 'CONFIRMED',
      },
    });
    if (locked.count === 0) {
      const err = new Error('Báo giá cho đơn hàng này đã được xử lý trước đó.');
      err.statusCode = 400;
      throw err;
    }
    return tx.order.findUnique({ where: { id: cartOrder.id }, include: { items: true } });
  });

  await notifyAllAdmins({
    type: finalPaymentMethod === 'BANK_TRANSFER' ? 'ADMIN_BANK_TRANSFER' : 'ADMIN_NEW_COD',
    orderId: updatedOrder.id,
    title: `Khách đồng ý báo giá đơn #${updatedOrder.orderCode}`,
    message: `${updatedOrder.recipientName} đã duyệt báo giá ${updatedOrder.totalPayNow.toLocaleString('vi-VN')} ₫ (${
      finalPaymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'COD'
    }).`,
  });

  return { order: updatedOrder, linkedOrder: updatedOrder };
};

module.exports = {
  createCustomCakeOrder,
  getMyCustomCakeOrders,
  respondToQuote,
};