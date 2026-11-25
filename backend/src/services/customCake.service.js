const prisma = require('../config/database');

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
  if (!Number.isFinite(numericPrice) || numericPrice < 100000) {
    const err = new Error('Mức giá mong muốn tối thiểu là 100.000 ₫.');
    err.statusCode = 400;
    throw err;
  }

  return prisma.customCakeOrder.create({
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
};

const getMyCustomCakeOrders = async (userId) => {
  return prisma.customCakeOrder.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
};

module.exports = {
  createCustomCakeOrder,
  getMyCustomCakeOrders,
};