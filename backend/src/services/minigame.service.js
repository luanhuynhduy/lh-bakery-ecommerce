const crypto = require('crypto');
const prisma = require('../config/database');
const siteConfigService = require('./siteConfig.service');

const generateVoucherCode = (prefix) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let rand = '';
  for (let i = 0; i < 6; i += 1) {
    rand += chars[bytes[i] % chars.length];
  }
  return `LH${prefix}-${rand}`;
};

const pickWeighted = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) return null;
  const totalWeight = items.reduce((sum, it) => sum + Math.max(1, Number(it.weight || 1)), 0);
  let r = Math.random() * totalWeight;
  for (const item of items) {
    r -= Math.max(1, Number(item.weight || 1));
    if (r <= 0) return item;
  }
  return items[items.length - 1];
};

const formatRewardCodePrefix = (reward) => {
  if (!reward) return 'GIFT';
  if (reward.type === 'FREESHIP') {
    return reward.value > 0 ? `FS${Math.round(reward.value / 1000)}K` : 'FS';
  }
  if (reward.type === 'PERCENT') {
    return `P${reward.value}`;
  }
  return reward.value >= 1000 ? `${Math.round(reward.value / 1000)}K` : `${reward.value}`;
};

const formatCoinLabel = (reward) => {
  if (!reward || reward.type === 'NONE') return 'NONE';
  if (reward.type === 'FREESHIP') {
    return reward.value > 0 ? `FS ${Math.round(reward.value / 1000)}K` : 'FREESHIP';
  }
  if (reward.type === 'PERCENT') return `-${reward.value}%`;
  return reward.value >= 1000 ? `${Math.round(reward.value / 1000)}K` : `${reward.value}₫`;
};

const getCooldownInfo = async (userId, gameType, cooldownHours = 12, db = prisma) => {
  const safeHours = Math.max(0, Number(cooldownHours ?? 12));
  if (safeHours <= 0) {
    return { canPlay: true, remainingMs: 0, nextPlayAt: null };
  }

  const cooldownMs = safeHours * 60 * 60 * 1000;
  const lastPlay = await db.minigamePlay.findFirst({
    where: { userId, gameType },
    orderBy: { createdAt: 'desc' },
  });

  if (!lastPlay) {
    return { canPlay: true, remainingMs: 0, nextPlayAt: null };
  }

  const elapsed = Date.now() - new Date(lastPlay.createdAt).getTime();
  if (elapsed >= cooldownMs) {
    return { canPlay: true, remainingMs: 0, nextPlayAt: null };
  }

  return {
    canPlay: false,
    remainingMs: cooldownMs - elapsed,
    nextPlayAt: new Date(new Date(lastPlay.createdAt).getTime() + cooldownMs).toISOString(),
  };
};

const getStatus = async (userId) => {
  const config = await siteConfigService.getMinigameConfig();
  const cooldownHours = config.cooldownHours;

  const [luckyDraw, luckyWheel, scratchCard, coinShake, cakePuzzle] = await Promise.all([
    getCooldownInfo(userId, 'LUCKY_DRAW', cooldownHours),
    getCooldownInfo(userId, 'LUCKY_WHEEL', cooldownHours),
    getCooldownInfo(userId, 'SCRATCH_CARD', cooldownHours),
    getCooldownInfo(userId, 'COIN_SHAKE', cooldownHours),
    getCooldownInfo(userId, 'CAKE_PUZZLE', cooldownHours),
  ]);

  return {
    luckyDraw,
    luckyWheel,
    scratchCard,
    coinShake,
    cakePuzzle,
    wheelSlices: config.games.LUCKY_WHEEL.slices,
    config,
  };
};

const createRewardVoucher = async (userId, reward, source, expiryDays = 30, db = prisma) => {
  const prefix = formatRewardCodePrefix(reward);
  const expiresAt = new Date(Date.now() + Math.max(1, Number(expiryDays || 30)) * 24 * 60 * 60 * 1000);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await siteConfigService.createEnrichedVoucher(
        {
          code: generateVoucherCode(prefix),
          userId,
          title: reward.label,
          discountType: reward.type,
          discountValue: reward.value,
          minOrderValue: reward.minOrderValue || 0,
          maxDiscount: reward.maxDiscount || 0,
          source,
          expiresAt,
        },
        db
      );
    } catch (err) {
      if (err.code === 'P2002' && attempt < 3) continue;
      throw err;
    }
  }
  return null;
};

// Thực thi lượt chơi nguyên tử với PostgreSQL advisory lock để chống spam nhiều request song song
const runAtomicPlay = async (userId, gameType, actionLabel, resolveRewardFn) => {
  const config = await siteConfigService.getMinigameConfig();
  const gameCfg = config.games?.[gameType];
  if (!gameCfg || !gameCfg.enabled) {
    const err = new Error('Trò chơi này hiện đang được quản trị viên tạm tắt. Vui lòng thử trò khác nhé!');
    err.statusCode = 400;
    throw err;
  }

  await siteConfigService.ensureConfigTables();

  const { voucher, extra } = await prisma.$transaction(async (tx) => {
    const lockKey = `minigame:${userId}:${gameType}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const cd = await getCooldownInfo(userId, gameType, config.cooldownHours, tx);
    if (!cd.canPlay) {
      const hours = Math.floor(cd.remainingMs / 3600000);
      const mins = Math.ceil((cd.remainingMs % 3600000) / 60000);
      const timeText = hours > 0 ? `${hours} giờ ${mins} phút` : `${mins} phút`;
      const err = new Error(`Bạn vừa ${actionLabel} rồi! Vui lòng quay lại sau ${timeText} nữa.`);
      err.statusCode = 429;
      throw err;
    }

    const { reward, extra: meta } = resolveRewardFn(gameCfg);
    let mintedVoucher = null;
    if (reward) {
      mintedVoucher = await createRewardVoucher(userId, reward, gameType, config.voucherExpiryDays, tx);
    }

    await tx.minigamePlay.create({
      data: {
        userId,
        gameType,
        won: Boolean(mintedVoucher),
        reward: mintedVoucher ? mintedVoucher.title : null,
      },
    });

    return { voucher: mintedVoucher, extra: meta || {} };
  });

  const nextCooldown = await getCooldownInfo(userId, gameType, config.cooldownHours);
  return { voucher, nextCooldown, extra };
};

const playLuckyDraw = async (userId) => {
  const { voucher, nextCooldown } = await runAtomicPlay(userId, 'LUCKY_DRAW', 'bốc thăm', (gameCfg) => {
    const isWin = Math.random() * 100 < Number(gameCfg.winRate || 0);
    const reward = isWin && gameCfg.rewards.length > 0 ? pickWeighted(gameCfg.rewards) : null;
    return { reward };
  });

  return {
    won: Boolean(voucher),
    message: voucher
      ? `Chúc mừng! Bạn trúng ${voucher.title} (Mã: ${voucher.code}).`
      : 'Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

const playLuckyWheel = async (userId) => {
  const { voucher, nextCooldown, extra } = await runAtomicPlay(userId, 'LUCKY_WHEEL', 'quay thưởng', (gameCfg) => {
    const slices = gameCfg.slices || [];
    const pickedSlice = pickWeighted(slices) || slices[0];
    const sliceIndex = Math.max(0, slices.findIndex((s) => s.index === pickedSlice.index));
    const slice = slices[sliceIndex];
    let reward = null;

    if (slice?.isWin && slice.type !== 'NONE') {
      const title =
        slice.label && !/^Voucher \d+k$/i.test(slice.label)
          ? slice.label
          : slice.type === 'FREESHIP'
            ? slice.value > 0
              ? `Voucher Freeship ${Number(slice.value).toLocaleString('vi-VN')} ₫`
              : 'Voucher Miễn phí vận chuyển'
            : slice.type === 'PERCENT'
              ? `Voucher giảm ${slice.value}%`
              : `Voucher giảm ${Number(slice.value).toLocaleString('vi-VN')} ₫`;

      reward = {
        label: title,
        type: slice.type,
        value: slice.value,
        minOrderValue: slice.minOrderValue || 0,
        maxDiscount: slice.maxDiscount || 0,
      };
    }

    return {
      reward,
      extra: { sliceIndex, sliceLabel: slice?.label || 'Chúc may mắn' },
    };
  });

  return {
    won: Boolean(voucher),
    sliceIndex: extra.sliceIndex,
    sliceLabel: extra.sliceLabel,
    message: voucher
      ? `Chúc mừng! Bạn quay trúng ${voucher.title} (Mã: ${voucher.code}).`
      : 'Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

const playScratchCard = async (userId) => {
  const { voucher, nextCooldown } = await runAtomicPlay(userId, 'SCRATCH_CARD', 'cào thẻ', (gameCfg) => {
    const isWin = Math.random() * 100 < Number(gameCfg.winRate || 0);
    const reward = isWin && gameCfg.rewards.length > 0 ? pickWeighted(gameCfg.rewards) : null;
    return { reward };
  });

  return {
    won: Boolean(voucher),
    message: voucher
      ? `Chúc mừng! Bạn cào trúng ${voucher.title} (Mã: ${voucher.code}).`
      : 'Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

const playCoinShake = async (userId) => {
  const { voucher, nextCooldown, extra } = await runAtomicPlay(userId, 'COIN_SHAKE', 'lắc xu', (gameCfg) => {
    const isWin = Math.random() * 100 < Number(gameCfg.winRate || 0);
    const picked = isWin && gameCfg.rewards.length > 0 ? pickWeighted(gameCfg.rewards) : null;
    return { reward: picked, extra: { picked } };
  });

  const picked = extra.picked;
  return {
    won: Boolean(voucher),
    coinType: !voucher ? 'NONE' : picked?.type === 'FREESHIP' ? 'FREESHIP' : formatCoinLabel(picked),
    coinLabel: !voucher ? 'MAY MẮN' : formatCoinLabel(picked),
    message: voucher
      ? `Chúc mừng! Đồng xu may mắn mang về ${voucher.title} (Mã: ${voucher.code}).`
      : 'Đồng xu chưa có phần thưởng. Chúc bạn may mắn lần sau!',
    voucher,
    cooldown: nextCooldown,
  };
};

const playCakePuzzle = async (userId) => {
  const { voucher, nextCooldown } = await runAtomicPlay(userId, 'CAKE_PUZZLE', 'chơi ghép hình', (gameCfg) => {
    const isWin = Math.random() * 100 < Number(gameCfg.winRate ?? 100);
    const reward = isWin && gameCfg.rewards.length > 0 ? pickWeighted(gameCfg.rewards) : null;
    return { reward };
  });

  return {
    won: Boolean(voucher),
    message: voucher
      ? `Xuất sắc! Bạn đã hoàn thành bức hình 3×3 và nhận ${voucher.title} (Mã: ${voucher.code}).`
      : 'Bạn đã hoàn thành bức hình 3×3! Chúc bạn may mắn nhận voucher ở lượt sau.',
    voucher,
    cooldown: nextCooldown,
  };
};

const resetCooldowns = async (userId) => {
  await prisma.minigamePlay.deleteMany({ where: { userId } });
  return getStatus(userId);
};

module.exports = {
  getStatus,
  playLuckyDraw,
  playLuckyWheel,
  playScratchCard,
  playCoinShake,
  playCakePuzzle,
  resetCooldowns,
};
