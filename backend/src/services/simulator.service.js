const crypto = require('crypto');
const prisma = require('../config/database');
const { crawlProducts } = require('./crawler.service');
const { moderateComment } = require('./moderation.service');

const SIM_CUSTOMERS = [
  { fullName: 'Nguyễn Minh Anh', email: 'sim.minhanh@sim.lhbakery.local', phone: '0901234001' },
  { fullName: 'Trần Quốc Bảo', email: 'sim.quocbao@sim.lhbakery.local', phone: '0901234002' },
  { fullName: 'Lê Thảo Vy', email: 'sim.thaovy@sim.lhbakery.local', phone: '0901234003' },
  { fullName: 'Phạm Hoàng Nam', email: 'sim.hoangnam@sim.lhbakery.local', phone: '0901234004' },
  { fullName: 'Võ Ngọc Hân', email: 'sim.ngochan@sim.lhbakery.local', phone: '0901234005' },
  { fullName: 'Đặng Gia Huy', email: 'sim.giahuy@sim.lhbakery.local', phone: '0901234006' },
  { fullName: 'Alex Nguyen', email: 'sim.alex@sim.lhbakery.local', phone: '0901234007' },
  { fullName: 'Sarah Tran', email: 'sim.sarah@sim.lhbakery.local', phone: '0901234008' },
  { fullName: 'Bùi Khánh Linh', email: 'sim.khanhlinh@sim.lhbakery.local', phone: '0901234009' },
  { fullName: 'Hoàng Tuấn Kiệt', email: 'sim.tuankiet@sim.lhbakery.local', phone: '0901234010' },
];

const DELIVERY_AREAS = ['THU_DAU_MOT', 'THUAN_AN', 'TAN_UYEN', 'CU_CHI', 'TPHCM'];

const CLEAN_COMMENTS = [
  { rating: 5, content: 'Bánh kem mềm ẩm, kem tươi ít ngọt ăn cực kỳ vừa miệng!' },
  { rating: 5, content: 'Giao hàng đúng hẹn, hộp bánh đẹp và tặng kèm nến rất chu đáo.' },
  { rating: 5, content: 'Bánh thơm ngậy, cả gia đình mình ăn tiệc sinh nhật đều khen ngon.' },
  { rating: 4, content: 'Hương vị rất ổn, giao lạnh cẩn thận nên bánh vẫn giữ nguyên form.' },
  { rating: 5, content: 'Delicious cake! Soft sponge and super fresh cream, love it.' },
  { rating: 5, content: 'Amazing birthday cake, fast delivery and very neat packaging!' },
  { rating: 4, content: 'Mẫu bánh y hình, viết chữ lên mặt bánh rất đẹp và tinh tế.' },
  { rating: 5, content: 'Hương thơm thanh mát, cốt bánh xốp mịn không bị khô chút nào.' },
  { rating: 5, content: 'Đặt gấp trong ngày mà shop vẫn chuẩn bị cực kỳ chu đáo, rất ưng!' },
  { rating: 5, content: 'Vị ngọt thanh vừa phải, cả nhà ăn tráng miệng đều rất thích.' },
  { rating: 4, content: 'Trang trí bắt mắt, kem mịn không bị ngấy, rất đáng tiền.' },
  { rating: 5, content: 'Lần thứ ba đặt bánh tại LH Bakery rồi, chất lượng luôn đồng đều.' },
  { rating: 5, content: 'Fresh fruit topping, balanced sweetness, will definitely order again!' },
  { rating: 4, content: 'Nhân viên tư vấn nhiệt tình, giao bánh đúng khung giờ hẹn.' },
  { rating: 5, content: 'Bánh đóng gói kỹ, mở hộp ra thơm phức, ai cũng hỏi địa chỉ mua.' },
];

const FLAGGED_COMMENTS = [
  {
    rating: 1,
    content: 'Đồ ngu bán bánh như cứt, đm làm ăn vớ vẩn vcl',
    kind: 'VN_TOXIC',
  },
  {
    rating: 1,
    content: 'Shop làm ăn mất dạy thật sự, đéo bao giờ mua lại nữa dm',
    kind: 'VN_TOXIC',
  },
  {
    rating: 1,
    content: 'Bánh dở óc chó vkl, giao hàng chậm như rùa cmm',
    kind: 'VN_TOXIC',
  },
  {
    rating: 1,
    content: 'Lũ khốn nạn lừa đảo khách hàng, ăn như rác rưởi đmm',
    kind: 'VN_TOXIC',
  },
  {
    rating: 1,
    content: 'Thái độ phục vụ như cc, bực mình vãi lồn',
    kind: 'VN_TOXIC',
  },
  {
    rating: 1,
    content: 'What a shit bakery, fuck you guys and this garbage cake!',
    kind: 'EN_TOXIC',
  },
  {
    rating: 1,
    content: 'You guys are asshole scammers, bullshit service wtf',
    kind: 'EN_TOXIC',
  },
  {
    rating: 2,
    content: 'Bitch please this tastes like trash, total dumbass shop',
    kind: 'EN_TOXIC',
  },
  {
    rating: 1,
    content: 'Fucking awful cake, complete motherfucker waste of money',
    kind: 'EN_TOXIC',
  },
  {
    rating: 5,
    content: 'Vay tiền nhanh lãi 0% giải ngân 5 phút liên hệ zalo 0987654321 https://vaynhanh24h.vn',
    kind: 'SPAM',
  },
  {
    rating: 5,
    content: 'FREE GIFT CLICK HERE NOW http://bit.ly/nhan-qua-free nhận 500k miễn phí!!!',
    kind: 'SPAM',
  },
  {
    rating: 5,
    content: 'Tuyển CTV việc nhẹ lương cao 2tr/ngày inbox telegram @keovip88 ngay hôm nay',
    kind: 'SPAM',
  },
  {
    rating: 5,
    content: 'Chơi nổ hũ casino đổi thưởng uy tín nạp rút 1 giây tại www.nohu88vip.com',
    kind: 'SPAM',
  },
  {
    rating: 5,
    content: 'Kiếm tiền online tại nhà thu nhập 500k/giờ xem ngay https://t.me/kiemtiennhanh',
    kind: 'SPAM',
  },
];

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const shuffleCopy = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const ensureSimulatedUsers = async () => {
  const users = [];
  for (const c of SIM_CUSTOMERS) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      update: { fullName: c.fullName, phone: c.phone, isSimulated: true },
      create: {
        email: c.email,
        fullName: c.fullName,
        phone: c.phone,
        provider: 'LOCAL',
        role: 'CUSTOMER',
        isSimulated: true,
      },
    });
    users.push(user);
  }
  return users;
};

const getStatus = async () => {
  const [simUsersCount, simOrdersAgg, simApprovedReviews, simPendingReviews] = await Promise.all([
    prisma.user.count({ where: { isSimulated: true } }),
    prisma.order.aggregate({
      where: { isSimulated: true, revenueRecorded: true },
      _count: { id: true },
      _sum: { totalPayNow: true },
    }),
    prisma.review.count({ where: { isSimulated: true, status: 'APPROVED' } }),
    prisma.review.count({ where: { isSimulated: true, status: 'PENDING_REVIEW' } }),
  ]);

  return {
    simUsersCount,
    simOrdersCount: simOrdersAgg._count.id || 0,
    simRevenue: simOrdersAgg._sum.totalPayNow || 0,
    simApprovedReviews,
    simPendingReviews,
  };
};

const loadAllCatalogProducts = async () => {
  const firstPage = await crawlProducts({ category: 'all', page: 1, limit: 300 });
  const collected = [...(firstPage.products || [])];
  const totalPages = Math.max(1, Number(firstPage.totalPages) || 1);

  if (totalPages > 1) {
    const restPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        crawlProducts({ category: 'all', page: idx + 2, limit: 300 })
      )
    );
    for (const pg of restPages) {
      collected.push(...(pg.products || []));
    }
  }

  const seenUrls = new Set();
  return collected.filter((p) => {
    if (!p?.name || !p?.sourceUrl || seenUrls.has(p.sourceUrl)) return false;
    seenUrls.add(p.sourceUrl);
    return true;
  });
};

const runSimulation = async ({ orderCount = 12, minReviewsPerCake = 5 } = {}) => {
  const safeOrders = Math.min(40, Math.max(1, Number(orderCount) || 12));
  const safeMinPerCake = Math.min(10, Math.max(5, Number(minReviewsPerCake) || 5));
  // Random tổng số bình luận spam & tục tĩu dao động trong khoảng 30–40 bình luận
  const flaggedTargetCount = 30 + Math.floor(Math.random() * 11);

  const [users, catalog] = await Promise.all([ensureSimulatedUsers(), loadAllCatalogProducts()]);

  if (catalog.length === 0) {
    const err = new Error('Không tìm thấy sản phẩm bánh nào để giả lập.');
    err.statusCode = 400;
    throw err;
  }

  const createdOrders = [];
  for (let i = 0; i < safeOrders; i += 1) {
    const cust = pickRandom(users);
    const area = pickRandom(DELIVERY_AREAS);
    const paymentMethod = i % 2 === 0 ? 'BANK_TRANSFER' : 'COD';
    const shippingFee = area === 'TPHCM' ? 30000 : 0;
    const codFee = paymentMethod === 'COD' ? 15000 : 0;

    // Chọn 1–2 bánh ngẫu nhiên cho mỗi đơn
    const numItems = Math.random() < 0.35 ? 2 : 1;
    const itemsData = [];
    let subtotal = 0;

    for (let k = 0; k < numItems; k += 1) {
      const cake = pickRandom(catalog);
      const qty = Math.random() < 0.25 ? 2 : 1;
      const unitPrice = Number(cake.priceNumber || 280000);
      subtotal += unitPrice * qty;
      itemsData.push({
        productId: String(cake.id),
        productName: cake.name,
        productImg: cake.image || null,
        isCustom: false,
        unitPrice,
        quantity: qty,
      });
    }

    const totalPayNow = subtotal + shippingFee + codFee;
    // Rải đều thời gian đơn hàng từ hôm nay lùi về 12 ngày trước để biểu đồ sinh động
    const daysAgo = i < 2 ? 0 : Math.floor(Math.random() * 13);
    const orderDate = new Date(
      Date.now() - daysAgo * 24 * 60 * 60 * 1000 - Math.floor(Math.random() * 3600000)
    );
    const orderCode = `SIM-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${String(i).padStart(2, '0')}`;

    const order = await prisma.order.create({
      data: {
        orderCode,
        userId: cust.id,
        recipientName: cust.fullName,
        recipientPhone: cust.phone || '0901234567',
        deliveryArea: area,
        deliveryAddress: 'Địa chỉ giả lập kiểm thử doanh thu LH Bakery',
        paymentMethod,
        paymentStatus: 'PAID',
        revenueRecorded: true,
        subtotal,
        shippingFee,
        codFee,
        totalPayNow,
        status: 'COMPLETED',
        paidAt: orderDate,
        deliveredAt: orderDate,
        createdAt: orderDate,
        isSimulated: true,
        items: { create: itemsData },
      },
      include: { items: true },
    });

    createdOrders.push({
      orderCode: order.orderCode,
      customer: cust.fullName,
      paymentMethod,
      totalPayNow,
      paidAt: orderDate.toISOString(),
    });
  }

  // Chấm lọc AI trước một lượt cho từng mẫu bình luận để đảm bảo tốc độ cao khi sinh hàng trăm bình luận
  const uniqueTemplates = [...CLEAN_COMMENTS, ...FLAGGED_COMMENTS];
  const modCache = new Map();
  await Promise.all(
    uniqueTemplates.map(async (tpl) => {
      const mod = await moderateComment(tpl.content);
      modCache.set(tpl.content, mod);
    })
  );

  const verifiedCleanTemplates = CLEAN_COMMENTS.filter(
    (tpl) => !modCache.get(tpl.content)?.isFlagged
  );
  const safeCleanPoolSource = verifiedCleanTemplates.length > 0 ? verifiedCleanTemplates : [CLEAN_COMMENTS[0]];

  const verifiedFlaggedTemplates = FLAGGED_COMMENTS.filter(
    (tpl) => modCache.get(tpl.content)?.isFlagged
  );
  const safeFlaggedPoolSource =
    verifiedFlaggedTemplates.length > 0 ? verifiedFlaggedTemplates : FLAGGED_COMMENTS;

  const reviewRows = [];
  const createdReviewsLog = [];
  const nowMs = Date.now();

  // 1) Bảo đảm mỗi chi tiết bánh đều có ít nhất safeMinPerCake (mặc định 5) bình luận sạch
  for (const cake of catalog) {
    const perCakeTotal = safeMinPerCake + (Math.random() < 0.25 ? 1 : 0);
    const cleanPool = shuffleCopy(safeCleanPoolSource);
    const customerPool = shuffleCopy(users);

    for (let j = 0; j < perCakeTotal; j += 1) {
      const cust = customerPool[j % customerPool.length];
      const template = cleanPool[j % cleanPool.length];
      const mod = modCache.get(template.content) || { label: 'CLEAN', isFlagged: false, reason: '' };
      const status = 'APPROVED';
      const id = crypto.randomUUID();
      const createdAt = new Date(
        nowMs - Math.floor(Math.random() * 14 * 24 * 60 * 60 * 1000) - j * 60000
      );

      reviewRows.push({
        id,
        userId: cust.id,
        productUrl: cake.sourceUrl,
        productName: cake.name,
        rating: template.rating,
        content: template.content,
        sentiment: mod.label || 'CLEAN',
        status,
        moderationReason: mod.isFlagged ? mod.reason : null,
        isSimulated: true,
        createdAt,
        updatedAt: createdAt,
      });

      createdReviewsLog.push({
        id,
        customer: cust.fullName,
        productName: cake.name,
        content: template.content,
        aiLabel: mod.label || 'CLEAN',
        status,
        reason: mod.reason || '',
      });
    }
  }

  // 2) Random 30–40 bình luận spam / văng tục rải ngẫu nhiên lên các chi tiết bánh
  const flaggedLog = [];
  for (let i = 0; i < flaggedTargetCount; i += 1) {
    const cust = pickRandom(users);
    const cake = pickRandom(catalog);
    const template = pickRandom(safeFlaggedPoolSource);
    const mod = modCache.get(template.content) || {
      label: template.kind === 'SPAM' ? 'SPAM' : 'TOXIC',
      isFlagged: true,
      reason: 'Phát hiện vi phạm tiêu chuẩn cộng đồng',
    };
    const status = mod.isFlagged ? 'PENDING_REVIEW' : 'APPROVED';
    const id = crypto.randomUUID();
    const createdAt = new Date(nowMs - Math.floor(Math.random() * 3 * 24 * 60 * 60 * 1000));

    reviewRows.push({
      id,
      userId: cust.id,
      productUrl: cake.sourceUrl,
      productName: cake.name,
      rating: template.rating,
      content: template.content,
      sentiment: mod.label || 'TOXIC',
      status,
      moderationReason: mod.isFlagged ? mod.reason : null,
      isSimulated: true,
      createdAt,
      updatedAt: createdAt,
    });

    flaggedLog.push({
      id,
      customer: cust.fullName,
      productName: cake.name,
      content: template.content,
      aiLabel: mod.label || 'TOXIC',
      status,
      reason: mod.reason || '',
    });
  }

  // Ghi hàng loạt vào PostgreSQL theo từng lô 250 dòng
  const CHUNK_SIZE = 250;
  for (let idx = 0; idx < reviewRows.length; idx += CHUNK_SIZE) {
    const chunk = reviewRows.slice(idx, idx + CHUNK_SIZE);
    await prisma.review.createMany({ data: chunk });
  }

  // Đưa các bình luận spam/văng tục lên đầu nhật ký kết quả để dễ quan sát
  const createdReviews = [...flaggedLog, ...createdReviewsLog];

  const summary = await getStatus();
  return {
    message: `Đã giả lập ${createdOrders.length} đơn hàng và ${reviewRows.length} bình luận trên ${catalog.length} bánh (mỗi bánh tối thiểu ${safeMinPerCake} bình luận, kèm ${flaggedLog.length} bình luận spam/tục tĩu)!`,
    catalogCount: catalog.length,
    cleanReviewsCount: createdReviewsLog.length,
    flaggedReviewsCount: flaggedLog.length,
    createdOrders,
    createdReviews,
    summary,
  };
};

const resetSimulation = async () => {
  const simUsers = await prisma.user.findMany({
    where: { isSimulated: true },
    select: { id: true },
  });
  const simUserIds = simUsers.map((u) => u.id);

  const simOrders = await prisma.order.findMany({
    where: { isSimulated: true },
    select: { id: true },
  });
  const simOrderIds = simOrders.map((o) => o.id);

  const simReviews = await prisma.review.findMany({
    where: { isSimulated: true },
    select: { id: true },
  });
  const simReviewIds = simReviews.map((r) => r.id);

  await prisma.$transaction([
    prisma.notification.deleteMany({
      where: {
        OR: [
          ...(simUserIds.length ? [{ userId: { in: simUserIds } }] : []),
          ...(simOrderIds.length ? [{ orderId: { in: simOrderIds } }] : []),
          ...(simReviewIds.length ? [{ orderId: { in: simReviewIds } }] : []),
        ],
      },
    }),
    prisma.review.deleteMany({ where: { isSimulated: true } }),
    prisma.order.deleteMany({ where: { isSimulated: true } }),
    prisma.user.deleteMany({ where: { isSimulated: true } }),
  ]);

  const summary = await getStatus();
  return {
    message: 'Đã xóa toàn bộ dữ liệu giả lập và đưa hệ thống về trạng thái ban đầu!',
    summary,
  };
};

module.exports = {
  getStatus,
  runSimulation,
  resetSimulation,
};
