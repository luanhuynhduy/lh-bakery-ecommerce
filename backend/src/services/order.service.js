const crypto = require('crypto');
const prisma = require('../config/database');
const { crawlProducts } = require('./crawler.service');
const siteConfigService = require('./siteConfig.service');

const FREE_SHIP_AREAS = ['THU_DAU_MOT', 'THUAN_AN', 'TAN_UYEN', 'CU_CHI'];
const TPHCM_SHIP_FEE = 30000;
const COD_FEE = 15000;

const generateOrderCode = () => {
  const now = new Date();
  const ymd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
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

const computeVoucherDiscount = (voucher, subtotal, appliedShippingFee) => {
  const minOrderValue = Number(voucher.minOrderValue || 0);
  if (minOrderValue > 0 && subtotal < minOrderValue) {
    const err = new Error(
      `Voucher ${voucher.code} áp dụng cho đơn tối thiểu ${minOrderValue.toLocaleString('vi-VN')} ₫ (tiền bánh chưa gồm phí ship).`
    );
    err.statusCode = 400;
    throw err;
  }

  if (voucher.discountType === 'FREESHIP') {
    if (appliedShippingFee <= 0) {
      const err = new Error(
        'Khu vực hiện tại đã được miễn phí giao hàng (0 ₫), vui lòng bỏ chọn Voucher Freeship để tránh lãng phí.'
      );
      err.statusCode = 400;
      throw err;
    }
    const val = Number(voucher.discountValue || 0);
    return val > 0 ? Math.min(appliedShippingFee, val) : appliedShippingFee;
  }

  if (voucher.discountType === 'PERCENT') {
    const pct = Math.min(100, Math.max(0, Number(voucher.discountValue || 0)));
    let raw = Math.round((subtotal * pct) / 100);
    const maxCap = Number(voucher.maxDiscount || 0);
    if (maxCap > 0) {
      raw = Math.min(raw, maxCap);
    }
    return Math.min(subtotal, raw);
  }

  return Math.min(subtotal, Number(voucher.discountValue || 0));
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

  // Đối chiếu giá & tồn kho thực tế từ server cho các mẫu bánh có sẵn
  let catalogProducts = [];
  if (hasStandard) {
    try {
      const catalogRes = await crawlProducts({ category: 'all', page: 1, limit: 300 });
      catalogProducts = catalogRes.products || [];
    } catch (_) {
      catalogProducts = [];
    }
  }
  const catalogById = new Map(catalogProducts.map((p) => [String(p.id), p]));
  const catalogByName = new Map(
    catalogProducts.filter((p) => p?.name).map((p) => [String(p.name).trim(), p])
  );

  const normalizedItems = await Promise.all(
    items.map(async (item) => {
      const rawQty = Number(item.quantity ?? 1);
      if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 100) {
        const err = new Error('Số lượng sản phẩm phải là số nguyên từ 1 đến 100.');
        err.statusCode = 400;
        throw err;
      }

      if (item.isCustom) {
        const rawCustomPrice = Number(item.priceNumber || 0);
        if (!Number.isFinite(rawCustomPrice) || rawCustomPrice < 0 || rawCustomPrice > 500000000) {
          const err = new Error('Giá bánh thiết kế không hợp lệ.');
          err.statusCode = 400;
          throw err;
        }
        return {
          ...item,
          unitPrice: Math.round(rawCustomPrice),
          quantity: rawQty,
        };
      }

      const qty = rawQty;
      const itemId = item.id ? String(item.id) : null;
      const itemName = String(item.name || '').trim();
      const baseName = itemName.replace(/\s*\([^)]*\)\s*$/, '').trim();

      let dbProd = null;
      if (itemId) {
        dbProd = await prisma.product.findUnique({ where: { id: itemId } });
      }
      if (!dbProd && (itemName || baseName)) {
        dbProd = await prisma.product.findFirst({
          where: {
            OR: [
              ...(itemName ? [{ name: itemName }] : []),
              ...(baseName ? [{ name: baseName }] : []),
            ],
          },
        });
      }

      const catalogMatch =
        (itemId && catalogById.get(itemId)) ||
        catalogByName.get(itemName) ||
        catalogByName.get(baseName);

      if (dbProd?.isDeleted) {
        const err = new Error(`Sản phẩm "${itemName || dbProd.name}" hiện không còn kinh doanh.`);
        err.statusCode = 400;
        throw err;
      }

      const serverPrice = Number(dbProd?.priceNumber || catalogMatch?.priceNumber || 0);
      if ((!dbProd && !catalogMatch) || serverPrice <= 0) {
        const err = new Error(
          `Không tìm thấy thông tin giá hợp lệ cho sản phẩm "${itemName || itemId || 'không xác định'}". Vui lòng tải lại giỏ hàng.`
        );
        err.statusCode = 400;
        throw err;
      }

      const authoritativeStock =
        typeof dbProd?.stock === 'number'
          ? dbProd.stock
          : typeof catalogMatch?.stock === 'number'
            ? catalogMatch.stock
            : 10;

      if (qty > authoritativeStock) {
        const err = new Error(
          authoritativeStock <= 0
            ? `"${itemName || dbProd?.name || catalogMatch?.name}" hiện đã hết bánh!`
            : `"${itemName || dbProd?.name || catalogMatch?.name}" chỉ còn ${authoritativeStock} bánh tại tiệm.`
        );
        err.statusCode = 400;
        throw err;
      }

      return {
        ...item,
        resolvedProductId: dbProd?.id || catalogMatch?.id || itemId,
        resolvedProductName: dbProd?.name || catalogMatch?.name || itemName || 'Bánh kem LH Bakery',
        resolvedCategory: dbProd?.category || catalogMatch?.category || 'banh-kem',
        resolvedCategoryLabel: dbProd?.categoryLabel || catalogMatch?.categoryLabel || 'Bánh kem',
        resolvedSourceUrl: dbProd?.sourceUrl || catalogMatch?.sourceUrl || null,
        resolvedImage: dbProd?.image || catalogMatch?.image || item.image || null,
        authoritativeStock,
        unitPrice: serverPrice,
        quantity: qty,
      };
    })
  );

  // Kiểm tra tổng số lượng khi giỏ có nhiều dòng trùng sản phẩm
  const aggregatedQtyByProduct = new Map();
  for (const it of normalizedItems) {
    if (it.isCustom || !it.resolvedProductId) continue;
    const prev = aggregatedQtyByProduct.get(it.resolvedProductId) || { qty: 0, stock: it.authoritativeStock, name: it.resolvedProductName };
    prev.qty += it.quantity;
    if (prev.qty > prev.stock) {
      const err = new Error(
        prev.stock <= 0
          ? `"${prev.name}" hiện đã hết bánh!`
          : `"${prev.name}" chỉ còn ${prev.stock} bánh tại tiệm (giỏ hàng đang đặt ${prev.qty}).`
      );
      err.statusCode = 400;
      throw err;
    }
    aggregatedQtyByProduct.set(it.resolvedProductId, prev);
  }

  const normalizedStandard = normalizedItems.filter((i) => !i.isCustom);
  const subtotal = normalizedStandard.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  // Chỉ tính phí ship và phí COD cho phần bánh có giá thanh toán ngay
  const finalPaymentMethod = hasStandard
    ? paymentMethod === 'BANK_TRANSFER'
      ? 'BANK_TRANSFER'
      : 'COD'
    : 'WAIT_CONFIRM';

  const appliedShippingFee = hasStandard ? shippingFee : 0;
  const appliedCodFee = hasStandard && finalPaymentMethod === 'COD' ? COD_FEE : 0;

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

  if (voucherId) {
    await siteConfigService.ensureConfigTables();
  }

  // Thực hiện khóa Voucher + trừ tồn kho + tạo đơn + tạo thông báo trong cùng 1 transaction
  const { order, notification } = await prisma.$transaction(async (tx) => {
    let appliedVoucher = null;
    let discountAmount = 0;

    if (voucherId && hasStandard && subtotal > 0) {
      appliedVoucher = await tx.voucher.findFirst({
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

      const metaRows = await tx.$queryRaw`
        SELECT "minOrderValue", "maxDiscount"
        FROM "Voucher"
        WHERE "id" = ${appliedVoucher.id}
        LIMIT 1
      `;
      const enrichedVoucher = {
        ...appliedVoucher,
        minOrderValue: Number(metaRows?.[0]?.minOrderValue || 0),
        maxDiscount: Number(metaRows?.[0]?.maxDiscount || 0),
      };

      discountAmount = computeVoucherDiscount(enrichedVoucher, subtotal, appliedShippingFee);

      const marked = await tx.voucher.updateMany({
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

    // Giữ & trừ tồn kho nguyên tử cho bánh có sẵn ngay khi đặt đơn
    if (hasStandard) {
      await adjustStandardProductStock(
        normalizedStandard.map((it) => ({
          isCustom: false,
          productId: it.resolvedProductId,
          productName: it.resolvedProductName,
          category: it.resolvedCategory,
          categoryLabel: it.resolvedCategoryLabel,
          sourceUrl: it.resolvedSourceUrl,
          productImg: it.resolvedImage,
          authoritativeStock: it.authoritativeStock,
          unitPrice: it.unitPrice,
          quantity: it.quantity,
        })),
        -1,
        tx
      );
    }

    const createdOrder = await tx.order.create({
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
          create: normalizedItems.map((item) => ({
            productId: item.isCustom ? null : item.resolvedProductId || null,
            productName: String(item.resolvedProductName || item.name || 'Bánh kem LH Bakery'),
            productImg: item.resolvedImage || item.image || null,
            isCustom: Boolean(item.isCustom),
            unitPrice: item.unitPrice,
            quantity: item.quantity,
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

    const createdNotif = await tx.notification.create({
      data: {
        userId,
        title: notifTitle,
        message: notifMsg,
        type: hasCustom ? 'CUSTOM_REPLY' : 'ORDER',
        orderId: createdOrder.id,
      },
    });

    return { order: createdOrder, notification: createdNotif };
  });

  // 2. Tạo thông báo tự động cho toàn bộ Admin
  if (finalPaymentMethod === 'BANK_TRANSFER') {
    await notifyAllAdmins({
      type: 'ADMIN_BANK_TRANSFER',
      orderId: order.id,
      title: `Khách đã chuyển khoản đơn #${orderCode}`,
      message: `${order.recipientName} (${order.recipientPhone}) báo đã chuyển khoản ${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫. Vui lòng kiểm tra tài khoản ngân hàng và xác nhận thanh toán.`,
    });
  } else if (finalPaymentMethod === 'COD') {
    await notifyAllAdmins({
      type: 'ADMIN_NEW_COD',
      orderId: order.id,
      title: `Đơn hàng COD mới #${orderCode}`,
      message: `${order.recipientName} đặt đơn COD trị giá ${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫. Vui lòng chuẩn bị bánh và cập nhật trạng thái giao hàng.`,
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

// Tự động trừ / hoàn tồn kho nguyên tử các mẫu bánh có sẵn (delta = -1 khi đặt đơn, +1 khi hủy đơn)
const adjustStandardProductStock = async (items = [], delta = -1, db = prisma) => {
  // Gộp các dòng trùng productId để kiểm tra và cập nhật 1 lần nguyên tử
  const grouped = new Map();
  for (const item of items) {
    if (item.isCustom) continue;
    const qty = Math.max(1, Math.round(Number(item.quantity || 1)));
    const key = item.productId ? `id:${item.productId}` : `name:${String(item.productName || '').trim()}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.quantity += qty;
    } else {
      grouped.set(key, { ...item, quantity: qty });
    }
  }

  for (const item of grouped.values()) {
    const qty = item.quantity;

    let product = null;
    if (item.productId) {
      product = await db.product.findUnique({ where: { id: item.productId } });
    }
    if (!product && item.productName) {
      product = await db.product.findFirst({ where: { name: item.productName } });
    }

    if (delta < 0) {
      if (!product && item.productId) {
        const seedStock = typeof item.authoritativeStock === 'number' ? item.authoritativeStock : 10;
        if (qty > seedStock) {
          const err = new Error(`"${item.productName || 'Bánh kem'}" chỉ còn ${seedStock} bánh tại tiệm.`);
          err.statusCode = 400;
          throw err;
        }
        try {
          product = await db.product.create({
            data: {
              id: item.productId,
              name: item.productName || 'Bánh kem LH Bakery',
              category: item.category || 'banh-kem',
              categoryLabel: item.categoryLabel || 'Bánh kem',
              priceNumber: Number(item.unitPrice || 0),
              priceText: `${Number(item.unitPrice || 0).toLocaleString('vi-VN')} ₫`,
              stock: seedStock,
              isOutOfStock: seedStock <= 0,
              image: item.productImg || '',
              sourceUrl: item.sourceUrl || `lh://product/${item.productId}`,
              isDeleted: false,
            },
          });
        } catch (err) {
          if (err.code === 'P2002') {
            product = await db.product.findUnique({ where: { id: item.productId } });
          } else {
            throw err;
          }
        }
      }

      if (product) {
        const updated = await db.product.updateMany({
          where: { id: product.id, isDeleted: false, stock: { gte: qty } },
          data: { stock: { decrement: qty } },
        });
        if (updated.count === 0) {
          const err = new Error(`"${product.name}" hiện không đủ số lượng tồn kho để đặt.`);
          err.statusCode = 400;
          throw err;
        }
        const refreshed = await db.product.findUnique({
          where: { id: product.id },
          select: { stock: true },
        });
        if (refreshed && refreshed.stock <= 0) {
          await db.product.update({
            where: { id: product.id },
            data: { isOutOfStock: true },
          });
        }
      }
    } else if (product) {
      await db.product.update({
        where: { id: product.id },
        data: {
          stock: { increment: qty },
          isOutOfStock: false,
        },
      });
    }
  }
};

const restoreOrderVoucher = async (order, db = prisma) => {
  if (!order?.voucherCode || !order?.userId) return false;
  const res = await db.voucher.updateMany({
    where: {
      code: order.voucherCode,
      userId: order.userId,
      isUsed: true,
    },
    data: { isUsed: false },
  });
  return res.count > 0;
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

  const isBank = order.paymentMethod === 'BANK_TRANSFER';

  if (isBank) {
    if (order.paymentStatus !== 'PAID') {
      const err = new Error('Đơn chuyển khoản chưa được cửa hàng xác nhận thanh toán.');
      err.statusCode = 400;
      throw err;
    }
    if (order.status !== 'SHIPPING' && order.status !== 'DELIVERED') {
      const err = new Error('Đơn hàng hiện chưa ở trạng thái đang giao để xác nhận nhận hàng.');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date();
    const res = await prisma.order.updateMany({
      where: {
        id: order.id,
        userId,
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
        status: { in: ['SHIPPING', 'DELIVERED'] },
      },
      data: {
        status: 'COMPLETED',
        revenueRecorded: true,
        deliveredAt: order.deliveredAt || now,
      },
    });
    if (res.count === 0) {
      const err = new Error('Đơn hàng đã được xác nhận hoặc thay đổi trạng thái trước đó.');
      err.statusCode = 400;
      throw err;
    }

    const updated = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: true },
    });

    await notifyAllAdmins({
      type: 'ADMIN_ORDER_COMPLETED',
      orderId: order.id,
      title: `Khách đã nhận đơn #${order.orderCode}`,
      message: `Khách ${order.recipientName} đã xác nhận nhận hàng (Chuyển khoản). Doanh thu +${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫ đã được ghi nhận.`,
    });

    return updated;
  }

  // Đơn COD: Khách xác nhận đã nhận hàng -> chuyển DELIVERED chờ Admin đối soát thu tiền COD
  if (order.status !== 'SHIPPING') {
    const err = new Error(
      order.status === 'DELIVERED'
        ? 'Bạn đã xác nhận nhận hàng COD, cửa hàng đang đối soát thu tiền.'
        : 'Đơn hàng hiện chưa ở trạng thái đang giao để xác nhận nhận hàng.'
    );
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  const res = await prisma.order.updateMany({
    where: {
      id: order.id,
      userId,
      status: 'SHIPPING',
    },
    data: {
      status: 'DELIVERED',
      deliveredAt: order.deliveredAt || now,
    },
  });
  if (res.count === 0) {
    const err = new Error('Đơn hàng đã được cập nhật trước đó.');
    err.statusCode = 400;
    throw err;
  }

  const updated = await prisma.order.findUnique({
    where: { id: order.id },
    include: { items: true },
  });

  await notifyAllAdmins({
    type: 'ADMIN_COD_VERIFY',
    orderId: order.id,
    title: `Khách báo đã nhận đơn COD #${order.orderCode}`,
    message: `Khách ${order.recipientName} đã xác nhận nhận hàng & thanh toán COD (${Number(order.totalPayNow || 0).toLocaleString('vi-VN')} ₫). Vui lòng đối soát tiền mặt với shipper và xác nhận hoàn tất.`,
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

  const { updated, voucherRestored } = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, userId },
      include: { items: true },
    });

    if (!order) {
      const err = new Error('Không tìm thấy đơn hàng.');
      err.statusCode = 404;
      throw err;
    }

    if (['SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'].includes(order.status)) {
      const err = new Error(
        order.status === 'SHIPPING'
          ? 'Đơn hàng đang trên đường giao nên không thể tự hủy. Vui lòng liên hệ hotline 0395566131.'
          : 'Đơn hàng này không thể hủy ở trạng thái hiện tại.'
      );
      err.statusCode = 400;
      throw err;
    }

    const res = await tx.order.updateMany({
      where: {
        id: order.id,
        userId,
        status: { notIn: ['SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'] },
      },
      data: {
        status: 'CANCELLED',
        cancelReason: cleanReason,
        cancelledAt: new Date(),
        revenueRecorded: false,
      },
    });

    if (res.count === 0) {
      const err = new Error('Đơn hàng đã thay đổi trạng thái và không thể hủy.');
      err.statusCode = 400;
      throw err;
    }

    const cancelled = await tx.order.findUnique({
      where: { id: order.id },
      include: { items: true },
    });

    // Hoàn tồn kho & hoàn voucher đúng 1 lần cho đơn vừa hủy
    await adjustStandardProductStock(order.items, +1, tx);
    const restored = await restoreOrderVoucher(order, tx);
    return { updated: cancelled, voucherRestored: restored };
  });

  const isBankTransfer = updated.paymentMethod === 'BANK_TRANSFER';

  // 1. Gửi thông báo cho Admin kèm lý do khách hủy
  await notifyAllAdmins({
    type: 'ADMIN_ORDER_CANCELLED',
    orderId: updated.id,
    title: `Khách đã hủy đơn #${updated.orderCode}`,
    message: `Khách ${updated.recipientName} (${updated.recipientPhone}) đã hủy đơn${
      isBankTransfer ? ' (Đơn chuyển khoản — cần hoàn tiền)' : ''
    }. Lý do: "${cleanReason}"`,
  });

  // 2. Thông báo cho khách (nếu chuyển khoản thì báo hoàn tiền 5–10 phút)
  const voucherNote = voucherRestored ? ` Mã voucher ${updated.voucherCode} đã được hoàn lại vào ví của bạn.` : '';
  const customerNotification = await prisma.notification.create({
    data: {
      userId,
      type: 'ORDER_CANCELLED',
      orderId: updated.id,
      title: `Đã hủy đơn hàng #${updated.orderCode}`,
      message: isBankTransfer
        ? `Đơn hàng #${updated.orderCode} đã được hủy thành công (Lý do: ${cleanReason}). Số tiền ${Number(
            updated.totalPayNow || 0
          ).toLocaleString('vi-VN')} ₫ sẽ được hoàn lại vào tài khoản ngân hàng của bạn trong khoảng 5–10 phút.${voucherNote}`
        : `Đơn hàng #${updated.orderCode} đã được hủy thành công. Lý do: ${cleanReason}${voucherNote}`,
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
  const [userRecord, orders, customOrders, rawVouchers, availableCampaigns] = await Promise.all([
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
    siteConfigService.getAvailableCampaignsForUser(userId),
  ]);

  const vouchers = await siteConfigService.attachVoucherExtraMeta(rawVouchers);

  // Chỉ tính các đơn đã hoàn tất / ghi nhận doanh thu vào hạng thành viên & tổng chi tiêu
  const completedOrders = orders.filter(
    (o) => o.status === 'COMPLETED' || o.revenueRecorded === true
  );
  const totalOrders = completedOrders.length;
  const totalSpent = completedOrders.reduce((sum, o) => sum + (Number(o.totalPayNow) || 0), 0);

  const tier = resolveCustomerTier(totalOrders);

  return {
    stats: {
      totalOrders,
      regularOrdersCount: completedOrders.filter((o) => !o.hasCustomItems).length,
      customOrdersCount: completedOrders.filter((o) => o.hasCustomItems).length,
      totalSpent,
      tier,
      loyaltyPoints: userRecord?.loyaltyPoints ?? 0,
    },
    orders,
    customOrders,
    vouchers,
    availableCampaigns,
  };
};

const generateLoyaltyVoucherCode = () => {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `LHPT${rand}`;
};

// Khách đánh giá đơn đã nhận -> +1 điểm tích lũy (chỉ 1 lần / đơn)
const submitOrderReview = async (userId, orderId, { rating, comment }) => {
  const numRating = Math.round(Number(rating ?? 5));
  const cleanRating = Number.isFinite(numRating) ? Math.min(5, Math.max(1, numRating)) : 5;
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
  adjustStandardProductStock,
  restoreOrderVoucher,
  computeVoucherDiscount,
  createOrder,
  getMyOrders,
  customerConfirmReceived,
  customerCancelOrder,
  submitOrderReview,
  redeemLoyaltyPoints,
  getAccountSummary,
};