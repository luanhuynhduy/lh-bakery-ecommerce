const prisma = require('../config/database');

const COOLDOWN_MS = 60 * 60 * 1000; // 1 tiếng

const WHEEL_SLICES = [
  { index: 0, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
  { index: 1, label: 'Chúc may mắn', type: 'NONE', value: 0, isWin: false },
  { index: 2, label: 'Freeship', type: 'FREESHIP', value: 0, isWin: true },
  { index: 3, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
  { index: 4, label: 'Chúc may mắn', type: 'NONE', value: 0, isWin: false },
  { index: 5, label: 'Voucher 100k', type: 'FIXED', value: 100000, isWin: true },
  { index: 6, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
  { index: 7, label: 'Chúc may mắn', type: 'NONE', value: 0, isWin: false },
  { index: 8, label: 'Freeship', type: 'FREESHIP', value: 0, isWin: true },
  { index: 9, label: 'Voucher 20k', type: 'FIXED', value: 20000, isWin: true },
];

const LUCKY_DRAW_REWARDS = [
  { label: 'Voucher giảm 20.000 ₫', type: 'FIXED', value: 20000 },
  { label: 'Voucher giảm 50.000 ₫', type: 'FIXED', value: 50000 },
  { label: 'Voucher giảm 100.000 ₫', type: 'FIXED', value: 100000 },
  { label: 'Voucher Miễn phí vận chuyển', type: 'FREESHIP', value: 0 },
];

const generateVoucherCode = (prefix) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 6; i += 1) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `LH${prefix}-${rand}`;
};

const getCooldownInfo = async (userId, gameType) => {
  const lastPlay = await prisma.minigamePlay.findFirst({
    where: { userId, gameType },
    orderBy: { createdAt: 'desc' },
  });

  if (!lastPlay) {
    return { canPlay: true, remainingMs: 0, nextPlayAt: null };
  }

  const elapsed = Date.now() - new Date(lastPlay.createdAt).getTime();
  if (elapsed >= COOLDOWN_MS) {
    return { canPlay: true, remainingMs: 0, nextPlayAt: null };
  }

  return {
    canPlay: false,
    remainingMs: COOLDOWN_MS - elapsed,
    nextPlayAt: new Date(new Date(lastPlay.createdAt).getTime() + COOLDOWN_MS).toISOString(),
  };
};

const getStatus = async (userId) => {
  const [luckyDraw, luckyWheel, scratchCard] = await Promise.all([
    getCooldownInfo(userId, 'LUCKY_DRAW'),
    getCooldownInfo(userId, 'LUCKY_WHEEL'),
    getCooldownInfo(userId, 'SCRATCH_CARD'),
  ]);

  return {
    luckyDraw,
    luckyWheel,
    scratchCard,
    wheelSlices: WHEEL_SLICES,
  };
};

const createRewardVoucher = async (userId, reward, source) => {
  const prefix = reward.type === 'FREESHIP' ? 'FS' : `${reward.value / 1000}K`;
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  return prisma.voucher.create({
    data: {
      code: generateVoucherCode(prefix),
      userId,
      title: reward.label,
      discountType: reward.type,
      discountValue: reward.value,
      source,
      expiresAt,
    },
  });
};

const playLuckyDraw = async (userId) => {
  const cd = await getCooldownInfo(userId, 'LUCKY_DRAW');
  if (!cd.canPlay) {
    const mins = Math.ceil(cd.remainingMs / 60000);
    const err = new Error(`Bạn vừa bốc thăm rồi! Vui lòng quay lại sau ${mins} phút nữa.`);
    err.statusCode = 429;
    throw err;
  }

  const isWin = Math.random() < 0.2;
  let voucher = null;

  if (isWin) {
    const picked = LUCKY_DRAW_REWARDS[Math.floor(Math.random() * LUCKY_DRAW_REWARDS.length)];
    voucher = await createRewardVoucher(userId, picked, 'LUCKY_DRAW');
  }

  await prisma.minigamePlay.create({
    data: {
      userId,
      gameType: 'LUCKY_DRAW',
      won: isWin,
      reward: voucher ? voucher.title : null,
    },
  });

  const nextCooldown = await getCooldownInfo(userId, 'LUCKY_DRAW');

  return {
    won: isWin,
    message: isWin
      ? `Chúc mừng! Bạn trúng ${voucher.title} (Mã: ${voucher.code}).`
      : 'Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

const playLuckyWheel = async (userId) => {
  const cd = await getCooldownInfo(userId, 'LUCKY_WHEEL');
  if (!cd.canPlay) {
    const mins = Math.ceil(cd.remainingMs / 60000);
    const err = new Error(`Bạn vừa quay thưởng rồi! Vui lòng quay lại sau ${mins} phút nữa.`);
    err.statusCode = 429;
    throw err;
  }

  const sliceIndex = Math.floor(Math.random() * WHEEL_SLICES.length);
  const slice = WHEEL_SLICES[sliceIndex];
  let voucher = null;

  if (slice.isWin) {
    const title =
      slice.type === 'FREESHIP'
        ? 'Voucher Miễn phí vận chuyển'
        : `Voucher giảm ${slice.value.toLocaleString('vi-VN')} ₫`;
    voucher = await createRewardVoucher(
      userId,
      { label: title, type: slice.type, value: slice.value },
      'LUCKY_WHEEL'
    );
  }

  await prisma.minigamePlay.create({
    data: {
      userId,
      gameType: 'LUCKY_WHEEL',
      won: slice.isWin,
      reward: voucher ? voucher.title : null,
    },
  });

  const nextCooldown = await getCooldownInfo(userId, 'LUCKY_WHEEL');

  return {
    won: slice.isWin,
    sliceIndex,
    sliceLabel: slice.label,
    message: slice.isWin
      ? `Chúc mừng! Bạn quay trúng ${voucher.title} (Mã: ${voucher.code}).`
      : 'Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

const playScratchCard = async (userId) => {
  const cd = await getCooldownInfo(userId, 'SCRATCH_CARD');
  if (!cd.canPlay) {
    const mins = Math.ceil(cd.remainingMs / 60000);
    const err = new Error(`Bạn vừa cào thẻ rồi! Vui lòng quay lại sau ${mins} phút nữa.`);
    err.statusCode = 429;
    throw err;
  }

  const isWin = Math.random() < 0.2;
  let voucher = null;

  if (isWin) {
    const picked = LUCKY_DRAW_REWARDS[Math.floor(Math.random() * LUCKY_DRAW_REWARDS.length)];
    voucher = await createRewardVoucher(userId, picked, 'SCRATCH_CARD');
  }

  await prisma.minigamePlay.create({
    data: {
      userId,
      gameType: 'SCRATCH_CARD',
      won: isWin,
      reward: voucher ? voucher.title : null,
    },
  });

  const nextCooldown = await getCooldownInfo(userId, 'SCRATCH_CARD');

  return {
    won: isWin,
    message: isWin
      ? `Chúc mừng! Bạn cào trúng ${voucher.title} (Mã: ${voucher.code}).`
      : 'Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

module.exports = {
  getStatus,
  playLuckyDraw,
  playLuckyWheel,
  playScratchCard,
};