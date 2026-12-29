const crypto = require('crypto');
const prisma = require('../config/database');

const MINIGAME_SETTING_KEY = 'MINIGAME_CONFIG';
const BANNER_SETTING_KEY = 'BANNER_CONFIG';

let ensurePromise = null;

const ensureConfigTables = async () => {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE "Voucher"
        ADD COLUMN IF NOT EXISTS "minOrderValue" INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "maxDiscount" INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "campaignId" TEXT
      `);

      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "Voucher_campaignId_idx" ON "Voucher"("campaignId")
      `);

      await prisma.$executeRawUnsafe(`
        CREATE UNIQUE INDEX IF NOT EXISTS "Voucher_userId_campaignId_key"
        ON "Voucher"("userId", "campaignId")
        WHERE "campaignId" IS NOT NULL
      `);

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "SiteSetting" (
          "key" TEXT NOT NULL,
          "value" JSONB NOT NULL,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("key")
        )
      `);

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "VoucherCampaign" (
          "id" TEXT NOT NULL,
          "code" TEXT NOT NULL,
          "title" TEXT NOT NULL,
          "description" TEXT,
          "discountType" TEXT NOT NULL,
          "discountValue" INTEGER NOT NULL DEFAULT 0,
          "minOrderValue" INTEGER NOT NULL DEFAULT 0,
          "maxDiscount" INTEGER NOT NULL DEFAULT 0,
          "usageLimit" INTEGER NOT NULL DEFAULT 0,
          "claimedCount" INTEGER NOT NULL DEFAULT 0,
          "isActive" BOOLEAN NOT NULL DEFAULT true,
          "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "expiresAt" TIMESTAMP(3) NOT NULL,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "VoucherCampaign_pkey" PRIMARY KEY ("id")
        )
      `);

      await prisma.$executeRawUnsafe(`
        CREATE UNIQUE INDEX IF NOT EXISTS "VoucherCampaign_code_key" ON "VoucherCampaign"("code")
      `);
    })().catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  return ensurePromise;
};

// =========================================================================
// 1. CẤU HÌNH MINIGAME & VOUCHER PHẦN THƯỞNG
// =========================================================================

const DEFAULT_MINIGAME_CONFIG = {
  cooldownHours: 12,
  voucherExpiryDays: 30,
  games: {
    LUCKY_DRAW: {
      enabled: true,
      title: 'Bốc thăm may mắn',
      winRate: 20,
      rewards: [
        { id: 'ld-20k', label: 'Voucher giảm 20.000 ₫', type: 'FIXED', value: 20000, minOrderValue: 0, maxDiscount: 0, weight: 30 },
        { id: 'ld-50k', label: 'Voucher giảm 50.000 ₫', type: 'FIXED', value: 50000, minOrderValue: 0, maxDiscount: 0, weight: 25 },
        { id: 'ld-100k', label: 'Voucher giảm 100.000 ₫', type: 'FIXED', value: 100000, minOrderValue: 0, maxDiscount: 0, weight: 15 },
        { id: 'ld-fs', label: 'Voucher Miễn phí vận chuyển', type: 'FREESHIP', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 30 },
      ],
    },
    LUCKY_WHEEL: {
      enabled: true,
      title: 'Vòng quay may mắn',
      slices: [
        { index: 0, label: 'Voucher 20k', type: 'FIXED', value: 20000, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
        { index: 1, label: 'Chúc may mắn', type: 'NONE', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: false },
        { index: 2, label: 'Freeship', type: 'FREESHIP', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
        { index: 3, label: 'Voucher 20k', type: 'FIXED', value: 20000, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
        { index: 4, label: 'Chúc may mắn', type: 'NONE', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: false },
        { index: 5, label: 'Voucher 100k', type: 'FIXED', value: 100000, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
        { index: 6, label: 'Voucher 20k', type: 'FIXED', value: 20000, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
        { index: 7, label: 'Chúc may mắn', type: 'NONE', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: false },
        { index: 8, label: 'Freeship', type: 'FREESHIP', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
        { index: 9, label: 'Voucher 20k', type: 'FIXED', value: 20000, minOrderValue: 0, maxDiscount: 0, weight: 10, isWin: true },
      ],
    },
    SCRATCH_CARD: {
      enabled: true,
      title: 'Cào thẻ bánh kem',
      winRate: 20,
      rewards: [
        { id: 'sc-20k', label: 'Voucher giảm 20.000 ₫', type: 'FIXED', value: 20000, minOrderValue: 0, maxDiscount: 0, weight: 30 },
        { id: 'sc-50k', label: 'Voucher giảm 50.000 ₫', type: 'FIXED', value: 50000, minOrderValue: 0, maxDiscount: 0, weight: 25 },
        { id: 'sc-100k', label: 'Voucher giảm 100.000 ₫', type: 'FIXED', value: 100000, minOrderValue: 0, maxDiscount: 0, weight: 15 },
        { id: 'sc-fs', label: 'Voucher Miễn phí vận chuyển', type: 'FREESHIP', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 30 },
      ],
    },
    COIN_SHAKE: {
      enabled: true,
      title: 'Lắc xu may mắn',
      winRate: 30,
      rewards: [
        { id: 'cs-100k', label: 'Voucher giảm 100.000 ₫', type: 'FIXED', value: 100000, minOrderValue: 0, maxDiscount: 0, weight: 33 },
        { id: 'cs-fs', label: 'Voucher Miễn phí vận chuyển', type: 'FREESHIP', value: 0, minOrderValue: 0, maxDiscount: 0, weight: 67 },
      ],
    },
    CAKE_PUZZLE: {
      enabled: true,
      title: 'Ghép hình bánh kem',
      winRate: 100,
      rewards: [
        {
          id: 'cp-fs10k',
          label: 'Voucher Freeship 10.000 ₫ (Áp dụng toàn bộ)',
          type: 'FREESHIP',
          value: 10000,
          minOrderValue: 0,
          maxDiscount: 0,
          weight: 100,
        },
      ],
    },
  },
};

const formatRewardLabel = (type, value) => {
  if (type === 'NONE') return 'Chúc may mắn';
  if (type === 'PERCENT') return `Voucher giảm ${value}%`;
  if (type === 'FREESHIP') {
    return value > 0
      ? `Voucher Freeship ${Number(value).toLocaleString('vi-VN')} ₫`
      : 'Voucher Miễn phí vận chuyển';
  }
  return `Voucher giảm ${Number(value).toLocaleString('vi-VN')} ₫`;
};

const toSafeNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const normalizeRewardItem = (item = {}, idx = 0, allowNone = false) => {
  const validTypes = allowNone
    ? ['FIXED', 'PERCENT', 'FREESHIP', 'NONE']
    : ['FIXED', 'PERCENT', 'FREESHIP'];
  const rawType = String(item.type || 'FIXED').toUpperCase();
  const type = validTypes.includes(rawType) ? rawType : 'FIXED';

  let value = Math.max(0, Math.round(toSafeNum(item.value, 0)));
  if (type === 'NONE') value = 0;
  else if (type === 'PERCENT') value = Math.min(100, Math.max(1, value || 10));
  else if (type === 'FIXED') value = Math.min(10000000, Math.max(1000, value || 20000));
  else if (type === 'FREESHIP') value = Math.min(1000000, value);

  const minOrderValue =
    type === 'NONE' ? 0 : Math.max(0, Math.round(toSafeNum(item.minOrderValue, 0)));
  const maxDiscount =
    type === 'PERCENT' ? Math.max(0, Math.round(toSafeNum(item.maxDiscount, 0))) : 0;
  const weight = Math.max(1, Math.min(10000, Math.round(toSafeNum(item.weight, 10))));
  const cleanLabel = String(item.label || '').trim() || formatRewardLabel(type, value);

  return {
    id: String(item.id || `rw-${idx}-${Date.now()}`),
    label: cleanLabel,
    type,
    value,
    minOrderValue,
    maxDiscount,
    weight,
  };
};

const normalizeMinigameConfig = (raw = {}) => {
  const base = JSON.parse(JSON.stringify(DEFAULT_MINIGAME_CONFIG));
  const cooldownHours = Math.max(
    0,
    Math.min(168, toSafeNum(raw.cooldownHours, base.cooldownHours))
  );
  const voucherExpiryDays = Math.max(
    1,
    Math.min(365, Math.round(toSafeNum(raw.voucherExpiryDays, base.voucherExpiryDays)))
  );

  const rawGames = raw.games || {};
  const games = {};

  for (const gameKey of ['LUCKY_DRAW', 'SCRATCH_CARD', 'COIN_SHAKE', 'CAKE_PUZZLE']) {
    const def = base.games[gameKey];
    const inc = rawGames[gameKey] || {};
    const rewardsSource =
      Array.isArray(inc.rewards) && inc.rewards.length > 0 ? inc.rewards : def.rewards;
    const rewards = rewardsSource
      .slice(0, 12)
      .map((r, idx) => normalizeRewardItem(r, idx, false));

    games[gameKey] = {
      enabled: typeof inc.enabled === 'boolean' ? inc.enabled : def.enabled,
      title: String(inc.title || def.title).trim() || def.title,
      winRate: Math.max(0, Math.min(100, toSafeNum(inc.winRate, def.winRate))),
      rewards: rewards.length > 0 ? rewards : def.rewards,
    };
  }

  const defWheel = base.games.LUCKY_WHEEL;
  const incWheel = rawGames.LUCKY_WHEEL || {};
  const rawSlices =
    Array.isArray(incWheel.slices) && incWheel.slices.length >= 4
      ? incWheel.slices.slice(0, 12)
      : defWheel.slices;

  games.LUCKY_WHEEL = {
    enabled: typeof incWheel.enabled === 'boolean' ? incWheel.enabled : defWheel.enabled,
    title: String(incWheel.title || defWheel.title).trim() || defWheel.title,
    slices: rawSlices.map((s, idx) => {
      const norm = normalizeRewardItem(s, idx, true);
      return {
        index: idx,
        label: norm.label,
        type: norm.type,
        value: norm.value,
        minOrderValue: norm.minOrderValue,
        maxDiscount: norm.maxDiscount,
        weight: norm.weight,
        isWin: norm.type !== 'NONE',
      };
    }),
  };

  return {
    cooldownHours: Number.isFinite(cooldownHours) ? cooldownHours : 12,
    voucherExpiryDays: Number.isFinite(voucherExpiryDays) ? voucherExpiryDays : 30,
    games,
  };
};

// =========================================================================
// 2. CẤU HÌNH BANNER CHỦ ĐỀ LỄ HỘI
// =========================================================================

const FESTIVAL_PRESETS = [
  {
    themeKey: 'DEFAULT',
    themeName: 'Thường ngày • LH Bakery',
    festivalIcon: '🎂',
    showAnnouncement: false,
    festivalAnnouncement:
      'Ưu đãi mỗi ngày: Giao lạnh miễn phí tại Thủ Dầu Một, Thuận An, Tân Uyên, Củ Chi & tặng kèm nến chúc mừng!',
    announcementBg: '#4A2C2A',
    announcementTextColor: '#FFF7EE',
    sideCard: {
      badge: 'LH Bakery • Tươi mỗi ngày',
      title: 'Chọn Chiếc Bánh Cho Dịp Đặc Biệt Hôm Nay',
      desc: 'Bánh được làm mới trong ngày, ít ngọt vừa miệng và giao lạnh cẩn thận tại Bình Dương & TP.HCM.',
      accentColor: '#C87D55',
      primaryCtaLabel: 'Xem thực đơn',
      primaryTargetTag: 'all',
      secondaryCtaLabel: 'Săn bánh đang giảm giá',
      secondaryTargetTag: 'sale',
    },
    slides: [
      {
        id: 'b1',
        enabled: true,
        badge: 'Ưu đãi trong ngày',
        title: 'Giảm đến 25% bộ sưu tập bánh kem tươi mỗi ngày',
        desc: 'Cốt bánh bông lan mềm ẩm kết hợp kem tươi ít ngọt, tặng kèm nến & thiệp chúc mừng theo yêu cầu.',
        ctaLabel: 'Xem bánh khuyến mãi',
        targetTag: 'sale',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#C87D55',
        overlayColor: '#2B1615',
      },
      {
        id: 'b2',
        enabled: true,
        badge: 'Bánh mới ra lò',
        title: 'Hương vị bánh bắp & Cheese Cake thanh nhẹ chuẩn gu',
        desc: 'Mỗi chiếc bánh được hoàn thiện tỉ mỉ trước khi giao để giữ trọn độ xốp mềm và hương thơm tự nhiên.',
        ctaLabel: 'Xem bánh mới',
        targetTag: 'new',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#C87D55',
        overlayColor: '#2B1615',
      },
      {
        id: 'b3',
        enabled: true,
        badge: 'Giao lạnh trong 2 giờ',
        title: 'Hơn 100 mẫu bánh sinh nhật & tiệc trà sẵn sàng phục vụ',
        desc: 'Hỗ trợ viết chữ miễn phí lên mặt bánh và đóng hộp cẩn thận trước khi giao tận tay.',
        ctaLabel: 'Xem mẫu bán chạy',
        targetTag: 'hot',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#C87D55',
        overlayColor: '#2B1615',
      },
    ],
  },
  {
    themeKey: 'TET',
    themeName: 'Tết Nguyên Đán • Xuân An Khang',
    festivalIcon: '🧧',
    showAnnouncement: true,
    festivalAnnouncement:
      '🧧 MỪNG XUÂN RẠNG RỠ: Đặt bánh Tết & hộp quà sum vầy — Chơi Minigame hái lộc đầu năm nhận Voucher 100K!',
    announcementBg: '#B91C1C',
    announcementTextColor: '#FEF3C7',
    sideCard: {
      badge: '🧧 Tết Sum Vầy • An Khang',
      title: 'Trao Ngọt Ngào • Đón Lộc Đầu Xuân',
      desc: 'Bộ sưu tập bánh kem sắc đỏ vàng may mắn, bánh bắp thơm lừng và tiệc trà đoàn viên đầu năm.',
      accentColor: '#C81E1E',
      primaryCtaLabel: 'Khám phá thực đơn Tết',
      primaryTargetTag: 'all',
      secondaryCtaLabel: 'Hái lộc Minigame đầu năm',
      secondaryTargetTag: 'minigame',
    },
    slides: [
      {
        id: 'tet-1',
        enabled: true,
        badge: '🧧 Mừng Tết Nguyên Đán',
        title: 'Bộ Sưu Tập Bánh Tài Lộc — Khai Xuân Ngọt Ngào',
        desc: 'Tặng kèm thiệp chúc Tết & bao lì xì LH Bakery cho mọi đơn bánh kem đặt trong dịp lễ.',
        ctaLabel: 'Xem bánh Tết',
        targetTag: 'hot',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#DC2626',
        overlayColor: '#450A0A',
      },
      {
        id: 'tet-2',
        enabled: true,
        badge: '✨ Ưu Đãi Đầu Năm',
        title: 'Săn Voucher Lì Xì Lên Đến 100.000 ₫ Tại Minigame',
        desc: 'Thử vận may Bốc thăm & Lắc xu mỗi ngày để rước lộc giảm giá cho bữa tiệc gia đình.',
        ctaLabel: 'Chơi Minigame ngay',
        targetTag: 'minigame',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#D97706',
        overlayColor: '#451A03',
      },
    ],
  },
  {
    themeKey: 'CHRISTMAS',
    themeName: 'Giáng Sinh • Merry Christmas',
    festivalIcon: '🎄',
    showAnnouncement: true,
    festivalAnnouncement:
      '🎄 MERRY CHRISTMAS: Ra mắt dòng bánh khúc cây Noel & bánh kem tuyết trắng — Giao lạnh tận cửa trong 2 giờ!',
    announcementBg: '#166534',
    announcementTextColor: '#FEF9C3',
    sideCard: {
      badge: '🎄 Mùa Lễ Hội Giáng Sinh',
      title: 'Bánh Ngọt Ấm Áp Cho Đêm Noel An Lành',
      desc: 'Hương vị socola Bỉ, dâu tây Đà Lạt và kem phô mai mát lạnh mang trọn không khí Giáng Sinh về nhà.',
      accentColor: '#15803D',
      primaryCtaLabel: 'Chọn bánh Giáng Sinh',
      primaryTargetTag: 'new',
      secondaryCtaLabel: 'Thiết kế bánh Noel riêng',
      secondaryTargetTag: 'custom-cake',
    },
    slides: [
      {
        id: 'noel-1',
        enabled: true,
        badge: '🎄 Merry Christmas',
        title: 'Ngọt Ngào Đêm Giáng Sinh Với Bánh Khúc Cây & Kem Tươi',
        desc: 'Thiết kế chủ đề ông già Noel, cây thông & người tuyết xinh xắn cho tiệc cuối năm.',
        ctaLabel: 'Khám phá bánh Noel',
        targetTag: 'new',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#16A34A',
        overlayColor: '#052E16',
      },
      {
        id: 'noel-2',
        enabled: true,
        badge: '🎁 Quà Tặng Noel',
        title: 'Ưu Đãi Tiệc Giáng Sinh — Đặt Bánh Hôm Nay Giảm Đến 25%',
        desc: 'Tặng kèm nến lấp lánh & thiệp chúc Giáng Sinh viết tay miễn phí.',
        ctaLabel: 'Săn bánh khuyến mãi',
        targetTag: 'sale',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#DC2626',
        overlayColor: '#3B0D12',
      },
    ],
  },
  {
    themeKey: 'MID_AUTUMN',
    themeName: 'Tết Trung Thu • Trăng Rằm Sum Họp',
    festivalIcon: '🥮',
    showAnnouncement: true,
    festivalAnnouncement:
      '🏮 ĐÊM HỘI TRĂNG RẰM: Bánh kem Trung Thu & bánh nướng ít ngọt thơm bùi — Đặt sớm nhận ngay ưu đãi đặc biệt!',
    announcementBg: '#92400E',
    announcementTextColor: '#FEF3C7',
    sideCard: {
      badge: '🏮 Đêm Trăng Đoàn Viên',
      title: 'Hương Vị Trung Thu Ngọt Dịu Cho Cả Gia Đình',
      desc: 'Kết hợp tinh tế giữa cốt bánh mềm ẩm hiện đại và nguyên liệu truyền thống thanh nhẹ.',
      accentColor: '#D97706',
      primaryCtaLabel: 'Xem thực đơn Trung Thu',
      primaryTargetTag: 'all',
      secondaryCtaLabel: 'Xem mẫu bán chạy',
      secondaryTargetTag: 'hot',
    },
    slides: [
      {
        id: 'tt-1',
        enabled: true,
        badge: '🏮 Tết Trung Thu',
        title: 'Trăng Rằm Sum Họp — Ngọt Lành Từng Miếng Bánh Tươi',
        desc: 'Món quà ý nghĩa gửi tặng người thân, đối tác và các bé trong đêm hội phá cỗ.',
        ctaLabel: 'Chọn bánh ngay',
        targetTag: 'hot',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#D97706',
        overlayColor: '#451A03',
      },
    ],
  },
  {
    themeKey: 'VALENTINE',
    themeName: 'Valentine 14/2 • Mùa Yêu Thương',
    festivalIcon: '💝',
    showAnnouncement: true,
    festivalAnnouncement:
      '💝 HAPPY VALENTINE 14/2: Thiết kế bánh trái tim viết thông điệp riêng & ưu đãi ngọt ngào dành cho cặp đôi!',
    announcementBg: '#BE185D',
    announcementTextColor: '#FFF1F2',
    sideCard: {
      badge: '💝 Valentine Ngọt Ngào',
      title: 'Gửi Trọn Lời Yêu Thương Qua Chiếc Bánh Kem',
      desc: 'Tùy chọn bánh hình trái tim, tông hồng pastel hoặc đỏ nhung quyến rũ cùng lời nhắn viết tay.',
      accentColor: '#DB2777',
      primaryCtaLabel: 'Thiết kế bánh đôi',
      primaryTargetTag: 'custom-cake',
      secondaryCtaLabel: 'Xem bánh đang khuyến mãi',
      secondaryTargetTag: 'sale',
    },
    slides: [
      {
        id: 'val-1',
        enabled: true,
        badge: '💝 Valentine 14/2',
        title: 'Ngọt Ngào Trao Nhau — Bánh Kem Dâu & Red Velvet Lãng Mạn',
        desc: 'Tặng kèm thiệp tình yêu & miễn phí viết thông điệp lên mặt bánh.',
        ctaLabel: 'Đặt bánh Valentine',
        targetTag: 'new',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#E11D48',
        overlayColor: '#4C0519',
      },
    ],
  },
  {
    themeKey: 'WOMENS_DAY',
    themeName: 'Quốc Tế Phụ Nữ 8/3 & 20/10',
    festivalIcon: '🌷',
    showAnnouncement: true,
    festivalAnnouncement:
      '🌷 TÔN VINH PHÁI ĐẸP: Bộ sưu tập bánh hoa kem tươi nghệ thuật — Gửi ngàn yêu thương đến mẹ, vợ & đồng nghiệp!',
    announcementBg: '#9D174D',
    announcementTextColor: '#FDF2F8',
    sideCard: {
      badge: '🌷 Dành Tặng Phái Đẹp',
      title: 'Món Quà Ngọt Ngào Thay Ngàn Lời Chúc',
      desc: 'Những mẫu bánh trang trí hoa kem bắt tay tinh xảo, ít ngọt và hộp quà sang trọng.',
      accentColor: '#DB2777',
      primaryCtaLabel: 'Chọn mẫu bánh tặng',
      primaryTargetTag: 'hot',
      secondaryCtaLabel: 'Tự thiết kế mẫu hoa',
      secondaryTargetTag: 'custom-cake',
    },
    slides: [
      {
        id: 'wd-1',
        enabled: true,
        badge: '🌷 Chúc Mừng Phái Đẹp',
        title: 'Nghệ Thuật Hoa Kem Tươi — Ngọt Thanh Dịu Dàng',
        desc: 'Thiết kế thanh lịch phù hợp tặng mẹ, người thương hoặc đặt tiệc tri ân công ty.',
        ctaLabel: 'Xem bộ sưu tập',
        targetTag: 'hot',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#EC4899',
        overlayColor: '#500724',
      },
    ],
  },
  {
    themeKey: 'HALLOWEEN',
    themeName: 'Halloween • Lễ Hội Hóa Trang',
    festivalIcon: '🎃',
    showAnnouncement: true,
    festivalAnnouncement:
      '🎃 HALLOWEEN NIGHT: Khám phá bánh kem bí ngô, socola đêm huyền bí & săn Voucher bất ngờ tại Minigame!',
    announcementBg: '#7C2D12',
    announcementTextColor: '#FFEDD5',
    sideCard: {
      badge: '🎃 Lễ Hội Halloween',
      title: 'Bữa Tiệc Bánh Ngọt Độc Đáo Đêm 31/10',
      desc: 'Tạo hình dễ thương, hương vị socola & phô mai đậm đà cho buổi tiệc hóa trang cùng bạn bè.',
      accentColor: '#EA580C',
      primaryCtaLabel: 'Xem mẫu bánh mới',
      primaryTargetTag: 'new',
      secondaryCtaLabel: 'Chơi Minigame nhận quà',
      secondaryTargetTag: 'minigame',
    },
    slides: [
      {
        id: 'hw-1',
        enabled: true,
        badge: '🎃 Happy Halloween',
        title: 'Trick or Treat — Tiệc Bánh Kem Huyền Bí & Vui Nhộn',
        desc: 'Sáng tạo mẫu bánh riêng với màu cam bí ngô, tím lavender hoặc đen socola.',
        ctaLabel: 'Thiết kế bánh ngay',
        targetTag: 'custom-cake',
        imageUrl: '',
        showTextOverlay: true,
        accentColor: '#EA580C',
        overlayColor: '#291105',
      },
    ],
  },
];

const DEFAULT_BANNER_CONFIG = FESTIVAL_PRESETS[0];

const VALID_TARGET_TAGS = ['all', 'sale', 'hot', 'new', 'minigame', 'custom-cake'];

const normalizeBannerSlide = (slide = {}, idx = 0) => {
  const targetTag = VALID_TARGET_TAGS.includes(slide.targetTag) ? slide.targetTag : 'all';
  return {
    id: String(slide.id || `slide-${idx + 1}-${Date.now()}`),
    enabled: slide.enabled !== false,
    badge: String(slide.badge || 'Ưu đãi LH Bakery').trim(),
    title: String(slide.title || 'Bánh kem tươi mỗi ngày tại LH Bakery').trim(),
    desc: String(slide.desc || '').trim(),
    ctaLabel: String(slide.ctaLabel || 'Xem ngay').trim(),
    targetTag,
    imageUrl: String(slide.imageUrl || '').trim(),
    showTextOverlay: slide.showTextOverlay !== false,
    accentColor: String(slide.accentColor || '#C87D55').trim() || '#C87D55',
    overlayColor: String(slide.overlayColor || '#2B1615').trim() || '#2B1615',
  };
};

const normalizeBannerConfig = (raw = {}) => {
  const base = JSON.parse(JSON.stringify(DEFAULT_BANNER_CONFIG));
  const rawSide = raw.sideCard || {};
  const rawSlides = Array.isArray(raw.slides) && raw.slides.length > 0 ? raw.slides : base.slides;

  const slides = rawSlides.slice(0, 8).map((s, idx) => normalizeBannerSlide(s, idx));

  return {
    themeKey: String(raw.themeKey || base.themeKey).trim() || 'CUSTOM',
    themeName: String(raw.themeName || base.themeName).trim() || 'Chủ đề lễ hội',
    festivalIcon: String(raw.festivalIcon || base.festivalIcon).trim() || '🎉',
    showAnnouncement: Boolean(raw.showAnnouncement),
    festivalAnnouncement: String(raw.festivalAnnouncement ?? base.festivalAnnouncement).trim(),
    announcementBg: String(raw.announcementBg || base.announcementBg).trim() || '#4A2C2A',
    announcementTextColor:
      String(raw.announcementTextColor || base.announcementTextColor).trim() || '#FFF7EE',
    sideCard: {
      badge: String(rawSide.badge || base.sideCard.badge).trim(),
      title: String(rawSide.title || base.sideCard.title).trim(),
      desc: String(rawSide.desc ?? base.sideCard.desc).trim(),
      accentColor: String(rawSide.accentColor || base.sideCard.accentColor).trim() || '#C87D55',
      primaryCtaLabel: String(rawSide.primaryCtaLabel || base.sideCard.primaryCtaLabel).trim(),
      primaryTargetTag: VALID_TARGET_TAGS.includes(rawSide.primaryTargetTag)
        ? rawSide.primaryTargetTag
        : 'all',
      secondaryCtaLabel: String(
        rawSide.secondaryCtaLabel ?? base.sideCard.secondaryCtaLabel
      ).trim(),
      secondaryTargetTag: VALID_TARGET_TAGS.includes(rawSide.secondaryTargetTag)
        ? rawSide.secondaryTargetTag
        : 'sale',
    },
    slides: slides.length > 0 ? slides : base.slides,
  };
};

// =========================================================================
// 3. ĐỌC / GHI SETTINGS
// =========================================================================

const getSetting = async (key) => {
  await ensureConfigTables();
  const rows = await prisma.$queryRaw`
    SELECT "value" FROM "SiteSetting" WHERE "key" = ${key} LIMIT 1
  `;
  return rows?.[0]?.value ?? null;
};

const setSetting = async (key, value) => {
  await ensureConfigTables();
  const jsonText = JSON.stringify(value);
  await prisma.$executeRaw`
    INSERT INTO "SiteSetting" ("key", "value", "updatedAt")
    VALUES (${key}, ${jsonText}::jsonb, NOW())
    ON CONFLICT ("key") DO UPDATE
    SET "value" = EXCLUDED."value", "updatedAt" = NOW()
  `;
  return value;
};

const getMinigameConfig = async () => {
  const stored = await getSetting(MINIGAME_SETTING_KEY);
  return normalizeMinigameConfig(stored || {});
};

const saveMinigameConfig = async (payload) => {
  const normalized = normalizeMinigameConfig(payload);
  await setSetting(MINIGAME_SETTING_KEY, normalized);
  return normalized;
};

const resetMinigameConfig = async () => {
  const normalized = normalizeMinigameConfig(DEFAULT_MINIGAME_CONFIG);
  await setSetting(MINIGAME_SETTING_KEY, normalized);
  return normalized;
};

const getBannerConfig = async () => {
  const stored = await getSetting(BANNER_SETTING_KEY);
  return normalizeBannerConfig(stored || {});
};

const saveBannerConfig = async (payload) => {
  const normalized = normalizeBannerConfig(payload);
  await setSetting(BANNER_SETTING_KEY, normalized);
  return normalized;
};

const resetBannerConfig = async () => {
  const normalized = normalizeBannerConfig(DEFAULT_BANNER_CONFIG);
  await setSetting(BANNER_SETTING_KEY, normalized);
  return normalized;
};

// =========================================================================
// 4. MỞ RỘNG CỘT VOUCHER & QUẢN LÝ CHIẾN DỊCH / PHÁT TẶNG VOUCHER
// =========================================================================

const attachVoucherExtraMeta = async (vouchers) => {
  if (!Array.isArray(vouchers) || vouchers.length === 0) return vouchers || [];
  await ensureConfigTables();
  const ids = vouchers.map((v) => v.id).filter(Boolean);
  if (ids.length === 0) return vouchers;

  const rows = await prisma.$queryRaw`
    SELECT "id", "minOrderValue", "maxDiscount", "campaignId"
    FROM "Voucher"
    WHERE "id" = ANY(${ids})
  `;
  const metaMap = new Map(rows.map((r) => [r.id, r]));

  return vouchers.map((v) => {
    const meta = metaMap.get(v.id);
    return {
      ...v,
      minOrderValue: Number(meta?.minOrderValue ?? v.minOrderValue ?? 0),
      maxDiscount: Number(meta?.maxDiscount ?? v.maxDiscount ?? 0),
      campaignId: meta?.campaignId ?? v.campaignId ?? null,
    };
  });
};

const createEnrichedVoucher = async (
  {
    code,
    userId,
    title,
    discountType,
    discountValue = 0,
    minOrderValue = 0,
    maxDiscount = 0,
    campaignId = null,
    source,
    isUsed = false,
    expiresAt,
  },
  db = prisma
) => {
  await ensureConfigTables();
  const safeMinOrder = Math.max(0, Math.round(Number(minOrderValue || 0)));
  const safeMaxDiscount =
    discountType === 'PERCENT' ? Math.max(0, Math.round(Number(maxDiscount || 0))) : 0;

  const created = await db.voucher.create({
    data: {
      code,
      userId,
      title,
      discountType,
      discountValue: Math.max(0, Math.round(Number(discountValue || 0))),
      source,
      isUsed: Boolean(isUsed),
      expiresAt,
    },
  });

  await db.$executeRaw`
    UPDATE "Voucher"
    SET "minOrderValue" = ${safeMinOrder},
        "maxDiscount" = ${safeMaxDiscount},
        "campaignId" = ${campaignId}
    WHERE "id" = ${created.id}
  `;

  return {
    ...created,
    minOrderValue: safeMinOrder,
    maxDiscount: safeMaxDiscount,
    campaignId,
  };
};

const randomAlphaNum = (len = 6) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
};

const sanitizeCampaignPayload = (payload = {}) => {
  const code = String(payload.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (!code || code.length < 3) {
    const err = new Error('Mã chiến dịch phải có ít nhất 3 ký tự (chữ in hoa, số, - hoặc _).');
    err.statusCode = 400;
    throw err;
  }

  const title = String(payload.title || '').trim();
  if (!title) {
    const err = new Error('Vui lòng nhập tên / mô tả ngắn cho voucher.');
    err.statusCode = 400;
    throw err;
  }

  const discountType = String(payload.discountType || 'FIXED').toUpperCase();
  if (!['FIXED', 'PERCENT', 'FREESHIP'].includes(discountType)) {
    const err = new Error('Loại giảm giá không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  let discountValue = Math.max(0, Math.round(Number(payload.discountValue || 0)));
  if (discountType === 'PERCENT') {
    discountValue = Math.min(100, Math.max(1, discountValue));
  } else if (discountType === 'FIXED' && discountValue <= 0) {
    const err = new Error('Vui lòng nhập số tiền giảm lớn hơn 0 ₫.');
    err.statusCode = 400;
    throw err;
  }

  const minOrderValue = Math.max(0, Math.round(Number(payload.minOrderValue || 0)));
  const maxDiscount =
    discountType === 'PERCENT' ? Math.max(0, Math.round(Number(payload.maxDiscount || 0))) : 0;
  const usageLimit = Math.max(0, Math.round(Number(payload.usageLimit || 0)));
  const isActive = payload.isActive !== false;

  const startsAt = payload.startsAt ? new Date(payload.startsAt) : new Date();
  const expiresAt = payload.expiresAt
    ? new Date(payload.expiresAt)
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const safeStartsAt = Number.isNaN(startsAt.getTime()) ? new Date() : startsAt;
  if (Number.isNaN(expiresAt.getTime())) {
    const err = new Error('Ngày hết hạn voucher không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  if (expiresAt <= safeStartsAt) {
    const err = new Error('Ngày hết hạn voucher phải sau thời điểm bắt đầu.');
    err.statusCode = 400;
    throw err;
  }

  return {
    code,
    title,
    description: payload.description ? String(payload.description).trim() : null,
    discountType,
    discountValue,
    minOrderValue,
    maxDiscount,
    usageLimit,
    isActive,
    startsAt: safeStartsAt,
    expiresAt,
  };
};

const listVoucherCampaigns = async () => {
  await ensureConfigTables();
  return prisma.$queryRaw`
    SELECT "id", "code", "title", "description", "discountType", "discountValue",
           "minOrderValue", "maxDiscount", "usageLimit", "claimedCount",
           "isActive", "startsAt", "expiresAt", "createdAt", "updatedAt"
    FROM "VoucherCampaign"
    ORDER BY "createdAt" DESC
  `;
};

const createVoucherCampaign = async (payload) => {
  await ensureConfigTables();
  const data = sanitizeCampaignPayload(payload);

  const dup = await prisma.$queryRaw`
    SELECT "id" FROM "VoucherCampaign" WHERE UPPER("code") = ${data.code} LIMIT 1
  `;
  if (dup.length > 0) {
    const err = new Error(`Mã chiến dịch "${data.code}" đã tồn tại.`);
    err.statusCode = 400;
    throw err;
  }

  const id = crypto.randomUUID();
  await prisma.$executeRaw`
    INSERT INTO "VoucherCampaign" (
      "id", "code", "title", "description", "discountType", "discountValue",
      "minOrderValue", "maxDiscount", "usageLimit", "claimedCount",
      "isActive", "startsAt", "expiresAt", "createdAt", "updatedAt"
    )
    VALUES (
      ${id}, ${data.code}, ${data.title}, ${data.description}, ${data.discountType},
      ${data.discountValue}, ${data.minOrderValue}, ${data.maxDiscount}, ${data.usageLimit},
      0, ${data.isActive}, ${data.startsAt}, ${data.expiresAt}, NOW(), NOW()
    )
  `;

  const rows = await prisma.$queryRaw`
    SELECT * FROM "VoucherCampaign" WHERE "id" = ${id} LIMIT 1
  `;
  return rows[0];
};

const updateVoucherCampaign = async (id, payload) => {
  await ensureConfigTables();
  const existingRows = await prisma.$queryRaw`
    SELECT * FROM "VoucherCampaign" WHERE "id" = ${id} LIMIT 1
  `;
  if (!existingRows.length) {
    const err = new Error('Không tìm thấy chiến dịch voucher.');
    err.statusCode = 404;
    throw err;
  }

  const merged = { ...existingRows[0], ...payload };
  const data = sanitizeCampaignPayload(merged);

  const dup = await prisma.$queryRaw`
    SELECT "id" FROM "VoucherCampaign"
    WHERE UPPER("code") = ${data.code} AND "id" <> ${id}
    LIMIT 1
  `;
  if (dup.length > 0) {
    const err = new Error(`Mã chiến dịch "${data.code}" đã được dùng bởi chiến dịch khác.`);
    err.statusCode = 400;
    throw err;
  }

  await prisma.$executeRaw`
    UPDATE "VoucherCampaign"
    SET "code" = ${data.code},
        "title" = ${data.title},
        "description" = ${data.description},
        "discountType" = ${data.discountType},
        "discountValue" = ${data.discountValue},
        "minOrderValue" = ${data.minOrderValue},
        "maxDiscount" = ${data.maxDiscount},
        "usageLimit" = ${data.usageLimit},
        "isActive" = ${data.isActive},
        "startsAt" = ${data.startsAt},
        "expiresAt" = ${data.expiresAt},
        "updatedAt" = NOW()
    WHERE "id" = ${id}
  `;

  const updatedRows = await prisma.$queryRaw`
    SELECT * FROM "VoucherCampaign" WHERE "id" = ${id} LIMIT 1
  `;
  return updatedRows[0];
};

const deleteVoucherCampaign = async (id) => {
  await ensureConfigTables();
  const res = await prisma.$executeRaw`
    DELETE FROM "VoucherCampaign" WHERE "id" = ${id}
  `;
  if (!res) {
    const err = new Error('Không tìm thấy chiến dịch voucher.');
    err.statusCode = 404;
    throw err;
  }
  return { id };
};

const resolveTierKeyFromOrders = (totalOrders) => {
  if (totalOrders > 20) return 'GOLD';
  if (totalOrders > 10) return 'SILVER';
  if (totalOrders > 5) return 'BRONZE';
  if (totalOrders >= 1) return 'POTENTIAL';
  return 'NEW';
};

const getCustomerDirectoryWithTiers = async () => {
  const [customers, orderCounts, customCounts] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'CUSTOMER', isSimulated: false },
      select: { id: true, fullName: true, email: true, phone: true, loyaltyPoints: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.order.groupBy({
      by: ['userId'],
      where: { status: { not: 'CANCELLED' }, isSimulated: false },
      _count: { id: true },
    }),
    prisma.customCakeOrder.groupBy({
      by: ['userId'],
      where: { status: { notIn: ['CANCELLED', 'CONFIRMED'] } },
      _count: { id: true },
    }),
  ]);

  const orderMap = new Map(orderCounts.map((r) => [r.userId, r._count.id]));
  const customMap = new Map(customCounts.map((r) => [r.userId, r._count.id]));

  return customers.map((c) => {
    const totalOrders = (orderMap.get(c.id) || 0) + (customMap.get(c.id) || 0);
    return {
      ...c,
      totalOrders,
      tierKey: resolveTierKeyFromOrders(totalOrders),
    };
  });
};

const getAdminVoucherOverview = async ({ source = 'ALL', status = 'ALL', search = '' } = {}) => {
  await ensureConfigTables();
  const now = new Date();

  const [campaigns, rawVouchers, customers, totalCount, usedCount, activeUnusedCount, expiredUnusedCount] =
    await Promise.all([
      listVoucherCampaigns(),
      prisma.voucher.findMany({
        where: {
          ...(source && source !== 'ALL' ? { source } : {}),
          ...(status === 'USED'
            ? { isUsed: true }
            : status === 'UNUSED'
              ? { isUsed: false, expiresAt: { gt: now } }
              : status === 'EXPIRED'
                ? { isUsed: false, expiresAt: { lte: now } }
                : {}),
        },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 250,
      }),
      getCustomerDirectoryWithTiers(),
      prisma.voucher.count(),
      prisma.voucher.count({ where: { isUsed: true } }),
      prisma.voucher.count({ where: { isUsed: false, expiresAt: { gt: now } } }),
      prisma.voucher.count({ where: { isUsed: false, expiresAt: { lte: now } } }),
    ]);

  let issuedVouchers = await attachVoucherExtraMeta(rawVouchers);
  const q = String(search || '').trim().toLowerCase();
  if (q) {
    issuedVouchers = issuedVouchers.filter(
      (v) =>
        String(v.code || '').toLowerCase().includes(q) ||
        String(v.title || '').toLowerCase().includes(q) ||
        String(v.user?.fullName || '').toLowerCase().includes(q) ||
        String(v.user?.email || '').toLowerCase().includes(q)
    );
  }

  return {
    stats: {
      totalVouchers: totalCount,
      usedVouchers: usedCount,
      activeUnusedVouchers: activeUnusedCount,
      expiredVouchers: expiredUnusedCount,
      totalCampaigns: campaigns.length,
      activeCampaigns: campaigns.filter(
        (c) => c.isActive && new Date(c.expiresAt) > now
      ).length,
    },
    campaigns,
    issuedVouchers,
    customers,
  };
};

const distributeVoucherToCustomers = async (payload = {}) => {
  await ensureConfigTables();

  const targetType = String(payload.targetType || 'ALL').toUpperCase();
  const targetTiers = Array.isArray(payload.targetTiers) ? payload.targetTiers : [];
  const selectedUserIds = Array.isArray(payload.userIds) ? payload.userIds : [];
  const discountType = String(payload.discountType || 'FIXED').toUpperCase();

  if (!['FIXED', 'PERCENT', 'FREESHIP'].includes(discountType)) {
    const err = new Error('Loại voucher không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  let discountValue = Math.max(0, Math.round(Number(payload.discountValue || 0)));
  if (discountType === 'PERCENT') {
    discountValue = Math.min(100, Math.max(1, discountValue));
  } else if (discountType === 'FIXED' && discountValue <= 0) {
    const err = new Error('Số tiền giảm phải lớn hơn 0 ₫.');
    err.statusCode = 400;
    throw err;
  }

  const minOrderValue = Math.max(0, Math.round(Number(payload.minOrderValue || 0)));
  const maxDiscount =
    discountType === 'PERCENT' ? Math.max(0, Math.round(Number(payload.maxDiscount || 0))) : 0;
  const expiryDays = Math.max(1, Math.min(365, Math.round(Number(payload.expiryDays || 30))));
  const title =
    String(payload.title || '').trim() || formatRewardLabel(discountType, discountValue);
  const codePrefix =
    String(payload.codePrefix || 'LHGIFT')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '') || 'LHGIFT';
  const sendNotification = payload.sendNotification !== false;

  const allCustomers = await getCustomerDirectoryWithTiers();
  let recipients = [];

  if (targetType === 'ALL') {
    recipients = allCustomers;
  } else if (targetType === 'TIER') {
    recipients = allCustomers.filter((c) => targetTiers.includes(c.tierKey));
  } else if (targetType === 'USERS') {
    const idSet = new Set(selectedUserIds);
    recipients = allCustomers.filter((c) => idSet.has(c.id));
  }

  if (recipients.length === 0) {
    const err = new Error('Không có khách hàng nào khớp với đối tượng nhận voucher.');
    err.statusCode = 400;
    throw err;
  }

  const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

  const createdVouchers = await prisma.$transaction(async (tx) => {
    const list = [];
    for (const cust of recipients) {
      const uniqueCode = `${codePrefix}-${randomAlphaNum(6)}`;
      const voucher = await createEnrichedVoucher(
        {
          code: uniqueCode,
          userId: cust.id,
          title,
          discountType,
          discountValue,
          minOrderValue,
          maxDiscount,
          source: 'ADMIN_GIFT',
          expiresAt,
        },
        tx
      );
      list.push({ voucher, customer: cust });
    }

    if (sendNotification) {
      await tx.notification.createMany({
        data: list.map(({ voucher, customer }) => ({
          userId: customer.id,
          type: 'SYSTEM',
          orderId: voucher.id,
          title: 'Bạn nhận được Voucher mới từ LH Bakery!',
          message: `Tiệm tặng bạn "${voucher.title}" (Mã: ${voucher.code}, HSD: ${expiresAt.toLocaleDateString('vi-VN')}). Xem ngay trong Kho Voucher của bạn!`,
        })),
      });
    }

    return list;
  });

  return {
    count: createdVouchers.length,
    recipients: createdVouchers.map((x) => ({
      userId: x.customer.id,
      fullName: x.customer.fullName,
      code: x.voucher.code,
    })),
  };
};

const revokeIssuedVoucher = async (voucherId) => {
  await ensureConfigTables();
  const existing = await prisma.voucher.findUnique({ where: { id: voucherId } });
  if (!existing) {
    const err = new Error('Không tìm thấy voucher.');
    err.statusCode = 404;
    throw err;
  }
  if (existing.isUsed) {
    const err = new Error('Không thể thu hồi voucher đã được khách hàng sử dụng.');
    err.statusCode = 400;
    throw err;
  }
  await prisma.voucher.delete({ where: { id: voucherId } });
  return { id: voucherId };
};

const getAvailableCampaignsForUser = async (userId) => {
  await ensureConfigTables();
  const campaigns = await prisma.$queryRaw`
    SELECT "id", "code", "title", "description", "discountType", "discountValue",
           "minOrderValue", "maxDiscount", "usageLimit", "claimedCount",
           "isActive", "startsAt", "expiresAt"
    FROM "VoucherCampaign"
    WHERE "isActive" = true
      AND "startsAt" <= NOW()
      AND "expiresAt" > NOW()
      AND ("usageLimit" = 0 OR "claimedCount" < "usageLimit")
    ORDER BY "createdAt" DESC
  `;

  if (!userId || campaigns.length === 0) {
    return campaigns.map((c) => ({ ...c, userClaimed: false }));
  }

  const campaignIds = campaigns.map((c) => c.id);
  const userClaimedRows = await prisma.$queryRaw`
    SELECT "id", "code", "isUsed", "campaignId", "createdAt"
    FROM "Voucher"
    WHERE "userId" = ${userId}
      AND "campaignId" = ANY(${campaignIds})
  `;
  const claimedMap = new Map(userClaimedRows.map((r) => [r.campaignId, r]));

  return campaigns.map((c) => {
    const claimed = claimedMap.get(c.id);
    return {
      ...c,
      userClaimed: Boolean(claimed),
      userVoucherId: claimed?.id || null,
      userVoucherCode: claimed?.code || null,
      userVoucherUsed: Boolean(claimed?.isUsed),
      userClaimedAt: claimed?.createdAt || null,
    };
  });
};

const claimCampaignOrCode = async (userId, { code, campaignId } = {}) => {
  await ensureConfigTables();
  const cleanCode = String(code || '').trim().toUpperCase();
  const now = new Date();

  // 1. Nếu khách nhập mã khớp thẳng với Voucher cá nhân trong ví của chính họ
  if (cleanCode && !campaignId) {
    const ownVoucher = await prisma.voucher.findFirst({
      where: { userId, code: cleanCode },
    });
    if (ownVoucher) {
      if (ownVoucher.isUsed) {
        const err = new Error(`Mã voucher ${cleanCode} đã được sử dụng trước đó.`);
        err.statusCode = 400;
        throw err;
      }
      if (new Date(ownVoucher.expiresAt) <= now) {
        const err = new Error(`Mã voucher ${cleanCode} đã hết hạn sử dụng.`);
        err.statusCode = 400;
        throw err;
      }
      const [enriched] = await attachVoucherExtraMeta([ownVoucher]);
      return {
        voucher: enriched,
        alreadyOwned: true,
        message: `Đã chọn mã voucher ${enriched.code} trong ví của bạn!`,
      };
    }
  }

  // 2. Tìm chiến dịch voucher theo campaignId hoặc code
  let campaignRows = [];
  if (campaignId) {
    campaignRows = await prisma.$queryRaw`
      SELECT * FROM "VoucherCampaign" WHERE "id" = ${campaignId} LIMIT 1
    `;
  } else if (cleanCode) {
    campaignRows = await prisma.$queryRaw`
      SELECT * FROM "VoucherCampaign" WHERE UPPER("code") = ${cleanCode} LIMIT 1
    `;
  }

  const campaign = campaignRows?.[0];
  if (!campaign) {
    const err = new Error('Mã voucher không tồn tại hoặc không thuộc tài khoản của bạn.');
    err.statusCode = 404;
    throw err;
  }

  if (!campaign.isActive) {
    const err = new Error('Chương trình voucher này hiện đang tạm ngưng.');
    err.statusCode = 400;
    throw err;
  }
  if (new Date(campaign.startsAt) > now) {
    const err = new Error('Chương trình voucher này chưa tới thời gian áp dụng.');
    err.statusCode = 400;
    throw err;
  }
  if (new Date(campaign.expiresAt) <= now) {
    const err = new Error('Mã voucher này đã hết hạn.');
    err.statusCode = 400;
    throw err;
  }

  // Kiểm tra khách đã nhận chiến dịch này chưa
  const existingRows = await prisma.$queryRaw`
    SELECT "id", "isUsed", "expiresAt"
    FROM "Voucher"
    WHERE "userId" = ${userId} AND "campaignId" = ${campaign.id}
    LIMIT 1
  `;

  if (existingRows.length > 0) {
    const existing = existingRows[0];
    if (existing.isUsed) {
      const err = new Error('Bạn đã nhận và sử dụng voucher của chương trình này rồi.');
      err.statusCode = 400;
      throw err;
    }
    if (new Date(existing.expiresAt) <= now) {
      const err = new Error('Voucher bạn đã lưu từ chương trình này đã hết hạn.');
      err.statusCode = 400;
      throw err;
    }
    const own = await prisma.voucher.findUnique({ where: { id: existing.id } });
    const [enriched] = await attachVoucherExtraMeta([own]);
    return {
      voucher: enriched,
      alreadyClaimed: true,
      message: `Voucher "${campaign.title}" đã có sẵn trong ví của bạn (${enriched.code}).`,
    };
  }

  if (Number(campaign.usageLimit) > 0 && Number(campaign.claimedCount) >= Number(campaign.usageLimit)) {
    const err = new Error('Mã voucher này đã hết lượt nhận.');
    err.statusCode = 400;
    throw err;
  }

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const updated = await tx.$executeRaw`
        UPDATE "VoucherCampaign"
        SET "claimedCount" = "claimedCount" + 1, "updatedAt" = NOW()
        WHERE "id" = ${campaign.id}
          AND "isActive" = true
          AND "startsAt" <= NOW()
          AND "expiresAt" > NOW()
          AND ("usageLimit" = 0 OR "claimedCount" < "usageLimit")
      `;
      if (!updated) {
        const err = new Error('Mã voucher đã hết lượt nhận hoặc hết hạn.');
        err.statusCode = 400;
        throw err;
      }

      const personalCode = `${campaign.code}-${randomAlphaNum(6)}`;
      return createEnrichedVoucher(
        {
          code: personalCode,
          userId,
          title: campaign.title,
          discountType: campaign.discountType,
          discountValue: campaign.discountValue,
          minOrderValue: campaign.minOrderValue,
          maxDiscount: campaign.maxDiscount,
          campaignId: campaign.id,
          source: 'ADMIN_CAMPAIGN',
          expiresAt: new Date(campaign.expiresAt),
        },
        tx
      );
    });
  } catch (err) {
    if (err.code === 'P2002' || err.code === '23505') {
      const errDup = new Error('Bạn đã nhận voucher của chương trình này rồi.');
      errDup.statusCode = 400;
      throw errDup;
    }
    throw err;
  }

  return {
    voucher: created,
    alreadyClaimed: false,
    message: `Đã lưu thành công voucher "${created.title}" (Mã: ${created.code})!`,
  };
};

module.exports = {
  ensureConfigTables,
  DEFAULT_MINIGAME_CONFIG,
  FESTIVAL_PRESETS,
  DEFAULT_BANNER_CONFIG,
  getMinigameConfig,
  saveMinigameConfig,
  resetMinigameConfig,
  getBannerConfig,
  saveBannerConfig,
  resetBannerConfig,
  attachVoucherExtraMeta,
  createEnrichedVoucher,
  listVoucherCampaigns,
  createVoucherCampaign,
  updateVoucherCampaign,
  deleteVoucherCampaign,
  getAdminVoucherOverview,
  distributeVoucherToCustomers,
  revokeIssuedVoucher,
  getAvailableCampaignsForUser,
  claimCampaignOrCode,
};
