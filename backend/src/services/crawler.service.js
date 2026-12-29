const crypto = require('crypto');
const https = require('https');
const axios = require('axios');
const cheerio = require('cheerio');
const prisma = require('../config/database');

const BASE_URL = 'https://givralbakery.com.vn';

const CORE_CATEGORIES = [
  { key: 'all', label: 'Tất cả bánh', url: `${BASE_URL}/danh-muc-san-pham/san-pham/` },
  { key: 'banh-kem', label: 'Bánh Kem', url: `${BASE_URL}/danh-muc-san-pham/san-pham/banh-kem/` },
  { key: 'new-collection', label: 'Bộ sưu tập mới', url: `${BASE_URL}/danh-muc-san-pham/san-pham/new-collection/` },
  { key: 'banh-bap', label: 'Bánh Bắp', url: `${BASE_URL}/danh-muc-san-pham/san-pham/banh-bap/` },
  { key: 'cheese-cake', label: 'Cheese Cake', url: `${BASE_URL}/danh-muc-san-pham/san-pham/cheese-cake/` },
  { key: 'rau-cau', label: 'Rau Câu', url: `${BASE_URL}/danh-muc-san-pham/san-pham/rau-cau/` },
  { key: 'tea-break', label: 'Tea Break', url: `${BASE_URL}/danh-muc-san-pham/san-pham/tea-break/` },
  { key: 'banh-nuong', label: 'Bánh Nướng', url: `${BASE_URL}/danh-muc-san-pham/san-pham/banh-nuong/` },
  { key: 'banh-cuoi', label: 'Bánh Cưới', url: `${BASE_URL}/danh-muc-san-pham/san-pham/banh-cuoi/` },
  { key: 'gateaux', label: 'Gateaux', url: `${BASE_URL}/danh-muc-san-pham/san-pham/gateaux/` },
];

const cacheStore = new Map();
const inFlightPools = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;
const EMPTY_BACKOFF_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MIN_ALL_PRODUCTS = 130;

const setCacheBounded = (key, entry) => {
  if (cacheStore.has(key)) {
    cacheStore.delete(key);
  }
  cacheStore.set(key, entry);
  if (cacheStore.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey) cacheStore.delete(oldestKey);
  }
};

const httpClient = axios.create({
  timeout: 18000,
  httpsAgent: new https.Agent({
    rejectUnauthorized: process.env.CRAWLER_INSECURE_TLS !== 'true',
  }),
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
    Referer: BASE_URL,
  },
});

const cleanText = (str) => (str || '').replace(/\s+/g, ' ').trim();

const toAbsoluteUrl = (rawUrl) => {
  if (!rawUrl) return '';
  const cleaned = rawUrl.trim();
  if (!cleaned || cleaned.startsWith('data:') || cleaned.startsWith('javascript:') || cleaned.startsWith('#')) {
    return '';
  }
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) return cleaned;
  if (cleaned.startsWith('//')) return `https:${cleaned}`;
  return `${BASE_URL}${cleaned.startsWith('/') ? '' : '/'}${cleaned}`;
};

const extractImageSrc = ($img) => {
  if (!$img || !$img.length) return '';
  const candidates = [
    $img.attr('data-src'),
    $img.attr('data-lazy-src'),
    $img.attr('data-original'),
    $img.attr('data-image'),
    $img.attr('src'),
  ];

  for (const src of candidates) {
    const abs = toAbsoluteUrl(src);
    if (abs && !/logo|icon|loading|spinner|placeholder|flag/i.test(abs)) {
      return abs;
    }
  }

  const srcset = $img.attr('data-srcset') || $img.attr('srcset');
  if (srcset) {
    const first = srcset.split(',')[0]?.trim().split(' ')[0];
    const abs = toAbsoluteUrl(first);
    if (abs) return abs;
  }
  return '';
};

const parsePriceNumber = (priceText) => {
  if (!priceText) return null;
  const match = String(priceText).match(/(\d{1,3}(?:[.,]\d{3})+)/);
  if (!match) return null;
  const num = Number(match[1].replace(/[^\d]/g, ''));
  return Number.isFinite(num) && num >= 10000 && num <= 50000000 ? num : null;
};

const formatVnd = (amount) => `${Number(amount).toLocaleString('vi-VN')} ₫`;

// Random giá chẵn 150.000 -> 600.000 (bước nhảy 10.000)
const generateRoundPrice = (seedText) => {
  const hash = crypto.createHash('md5').update(String(seedText || 'lh-bakery-cake')).digest();
  const minPrice = 150000;
  const maxPrice = 600000;
  const step = 10000;
  const totalSteps = Math.floor((maxPrice - minPrice) / step) + 1;
  const index = hash.readUInt32BE(0) % totalSteps;
  return minPrice + index * step;
};

const resolveCakePrice = (rawPriceText, seedKey) => {
  const parsed = parsePriceNumber(rawPriceText);
  if (parsed) {
    return {
      priceNumber: parsed,
      priceText: formatVnd(parsed),
      isGeneratedPrice: false,
    };
  }
  const generated = generateRoundPrice(seedKey);
  return {
    priceNumber: generated,
    priceText: formatVnd(generated),
    isGeneratedPrice: true,
  };
};

// Random số lượng bánh từ 0 đến 5 (0 = Hết bánh)
const generateCakeStock = (seedText) => {
  const hash = crypto
    .createHash('md5')
    .update(`lh-bakery-stock:${String(seedText || 'cake')}`)
    .digest();
  return hash.readUInt32BE(0) % 6;
};

// Gắn trạng thái HOT / SALE / NEW nhất quán theo từng mẫu bánh
const resolvePromoMeta = (seedText, priceNumber, rawBadge = '', categoryKey = '') => {
  const hash = crypto
    .createHash('md5')
    .update(`lh-bakery-promo:${String(seedText || 'cake')}`)
    .digest();
  const bucket = hash[0] % 100;
  const upperBadge = cleanText(rawBadge).toUpperCase();

  let isHot = false;
  let isSale = false;
  let isNew = categoryKey === 'new-collection' || upperBadge.includes('NEW');
  let discountPercent = 0;
  let originalPriceNumber = null;
  let originalPriceText = '';
  let badge = '';

  if (upperBadge.includes('SALE') || (!isNew && bucket >= 26 && bucket < 46)) {
    isSale = true;
    const percents = [10, 15, 20, 25];
    discountPercent = percents[hash[1] % percents.length];
    originalPriceNumber =
      Math.ceil((priceNumber / (1 - discountPercent / 100)) / 10000) * 10000;
    originalPriceText = formatVnd(originalPriceNumber);
    badge = `-${discountPercent}%`;
  } else if (bucket < 26) {
    isHot = true;
    badge = 'HOT';
  } else if (isNew || (bucket >= 46 && bucket < 66)) {
    isNew = true;
    badge = 'NEW';
  }

  return {
    isHot,
    isSale,
    isNew,
    discountPercent,
    originalPriceNumber,
    originalPriceText,
    badge,
  };
};

const tryFetchWooStoreApi = async (pagesToFetch = [1, 2]) => {
  const collected = [];
  const seen = new Set();

  const requests = pagesToFetch.map((p) =>
    httpClient
      .get(`${BASE_URL}/wp-json/wc/store/v1/products?per_page=100&page=${p}`, { timeout: 9000 })
      .then((res) => (Array.isArray(res.data) ? res.data : []))
      .catch(() => [])
  );

  const results = await Promise.all(requests);
  results.flat().forEach((item, idx) => {
    const name = cleanText(item?.name);
    const image = toAbsoluteUrl(item?.images?.[0]?.src);
    const sourceUrl = toAbsoluteUrl(item?.permalink);
    if (!name || !image) return;

    const dedupeKey = sourceUrl || `${name.toLowerCase()}|${image}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const minorUnit = Number(item?.prices?.currency_minor_unit ?? 0);
    const rawNum = item?.prices?.price ? Number(item.prices.price) / Math.pow(10, minorUnit) : null;
    const validRaw = rawNum && rawNum >= 10000 ? Math.round(rawNum) : null;
    const resolved = validRaw
      ? { priceNumber: validRaw, priceText: formatVnd(validRaw), isGeneratedPrice: false }
      : resolveCakePrice('', dedupeKey);

    const stock = generateCakeStock(dedupeKey);
    const catSlug = item?.categories?.[0]?.slug || 'banh-kem';
    const catName = item?.categories?.[0]?.name || 'LH Bakery';
    const promo = resolvePromoMeta(dedupeKey, resolved.priceNumber, item?.on_sale ? 'SALE' : '', catSlug);

    collected.push({
      id: `wc-${item.id || idx}-${Buffer.from(dedupeKey).toString('base64').slice(-8)}`,
      name,
      priceText: resolved.priceText,
      priceNumber: resolved.priceNumber,
      isGeneratedPrice: resolved.isGeneratedPrice,
      stock,
      isOutOfStock: stock === 0,
      ...promo,
      image,
      category: catSlug,
      categoryLabel: catName,
      sourceUrl: sourceUrl || BASE_URL,
    });
  });

  return collected;
};

const extractProductsFromHtml = (html, categoryKey, categoryLabel) => {
  const $ = cheerio.load(html);
  const products = [];
  const seen = new Set();

  const pushProduct = ({ name, priceText, image, badge, sourceUrl }) => {
    const cleanName = cleanText(name);
    const cleanImg = toAbsoluteUrl(image);
    const cleanUrl = toAbsoluteUrl(sourceUrl) || BASE_URL;

    if (!cleanName || !cleanImg) return;
    if (/^(xem chi tiết|mua ngay|đặt hàng|liên hệ|new|hot|sale)$/i.test(cleanName)) return;

    const dedupeKey = cleanUrl !== BASE_URL ? cleanUrl : `${cleanName.toLowerCase()}|${cleanImg}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    const resolved = resolveCakePrice(priceText, dedupeKey);
    const stock = generateCakeStock(dedupeKey);
    const promo = resolvePromoMeta(dedupeKey, resolved.priceNumber, badge, categoryKey);

    products.push({
      id: `${categoryKey}-${products.length}-${Buffer.from(dedupeKey).toString('base64').slice(-8)}`,
      name: cleanName,
      priceText: resolved.priceText,
      priceNumber: resolved.priceNumber,
      isGeneratedPrice: resolved.isGeneratedPrice,
      stock,
      isOutOfStock: stock === 0,
      ...promo,
      image: cleanImg,
      category: categoryKey,
      categoryLabel,
      sourceUrl: cleanUrl,
    });
  };

  const cardSelectors = [
    'ul.products li.product',
    '.products .product-small',
    '.products .product',
    '.product-list .product-item',
    '.product-grid .product-item',
    '.product-item',
    '.product-box',
    '.item-product',
    'article.product',
  ];

  for (const selector of cardSelectors) {
    const $cards = $(selector);
    if ($cards.length === 0) continue;

    $cards.each((_, el) => {
      const $card = $(el);
      const $img = $card.find('img').first();
      const image = extractImageSrc($img);
      if (!image) return;

      const $link =
        $card.find('a.woocommerce-LoopProduct-link, a[href*="/san-pham/"]').first().length
          ? $card.find('a.woocommerce-LoopProduct-link, a[href*="/san-pham/"]').first()
          : $card.find('a[href]').first();

      const name =
        $card.find('.woocommerce-loop-product__title, .product-title, .product-name, .title, .name, h2, h3, h4').first().text() ||
        $link.attr('title') ||
        $img.attr('alt');

      const priceText = $card
        .find('.price ins .amount, .price .amount, .price, .product-price')
        .first()
        .text();

      const badge = $card
        .find('.onsale, .badge-new, .product-badge, .new-badge, .label-new, .badge')
        .first()
        .text();

      pushProduct({
        name,
        priceText,
        image,
        badge,
        sourceUrl: $link.attr('href'),
      });
    });

    if (products.length >= 2) break;
  }

  if (products.length < 2) {
    $('a, button').each((_, el) => {
      const txt = cleanText($(el).text());
      if (!/^(xem chi tiết|chi tiết|mua ngay|đặt hàng)$/i.test(txt)) return;

      let $card = $(el).parent();
      for (let depth = 0; depth < 5 && $card.length; depth += 1) {
        const imgs = $card.find('img').filter((__, im) => Boolean(extractImageSrc($(im))));
        const sameBtns = $card.find('a, button').filter((__, b) =>
          /^(xem chi tiết|chi tiết|mua ngay|đặt hàng)$/i.test(cleanText($(b).text()))
        );
        if (imgs.length >= 1 && sameBtns.length === 1) {
          const $img = imgs.first();
          const image = extractImageSrc($img);
          const sourceUrl = $(el).attr('href') || $card.find('a[href]').first().attr('href');
          const cardText = $card.text();
          const priceMatch = cardText.match(/\d{1,3}(?:[.,]\d{3})+\s*(?:đ|₫|vnđ|vnd)?/i);

          let name = cleanText(
            $card.find('h2, h3, h4, h5, .title, .name, [class*="title"], [class*="name"]').first().text()
          );
          if (!name) {
            const lines = cardText
              .split('\n')
              .map((l) => cleanText(l))
              .filter(
                (l) =>
                  l.length >= 2 &&
                  !/^(new|hot|sale|liên hệ|xem chi tiết|chi tiết|mua ngay|đặt hàng)$/i.test(l) &&
                  !/^\d{1,3}(?:[.,]\d{3})+\s*(đ|₫|vnđ|vnd)?$/i.test(l)
              );
            name = lines[0] || $img.attr('alt') || '';
          }

          const badge = /\bNEW\b/i.test(cardText) ? 'NEW' : '';
          pushProduct({
            name,
            priceText: priceMatch ? priceMatch[0] : '',
            image,
            badge,
            sourceUrl,
          });
          break;
        }
        $card = $card.parent();
      }
    });
  }

  return products;
};

const crawlUrlBatch = async (tasks, targetLimit = 180) => {
  const merged = [];
  const seen = new Set();
  const BATCH_SIZE = 5;

  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    if (merged.length >= targetLimit) break;
    const chunk = tasks.slice(i, i + BATCH_SIZE);

    const results = await Promise.allSettled(
      chunk.map(async (task) => {
        const res = await httpClient.get(task.url);
        return extractProductsFromHtml(res.data, task.categoryKey, task.categoryLabel);
      })
    );

    results.forEach((r) => {
      if (r.status !== 'fulfilled') return;
      r.value.forEach((p) => {
        const key = p.sourceUrl !== BASE_URL ? p.sourceUrl : `${p.name.toLowerCase()}|${p.image}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(p);
        }
      });
    });
  }

  return merged;
};

const syncProductsWithDb = async (rawProducts = [], categoryFilter = 'all') => {
  let merged = [...rawProducts];
  try {
    if (!prisma.product) return merged;
    const dbProducts = await prisma.product.findMany();
    const dbMap = new Map(dbProducts.map((p) => [p.id, p]));

    const deriveTagFlags = (badge = '', existing = {}) => {
      const b = String(badge || '').toUpperCase();
      return {
        isHot: b === 'HOT' ? true : Boolean(existing.isHot),
        isSale: b.includes('SALE') || b.includes('%') ? true : Boolean(existing.isSale),
        isNew: b === 'NEW' ? true : Boolean(existing.isNew),
      };
    };

    const synced = [];
    const seenIds = new Set();

    for (const item of rawProducts) {
      const override = dbMap.get(item.id);
      if (override) {
        seenIds.add(item.id);
        if (override.isDeleted) continue;
        const badge = override.badge || '';
        synced.push({
          ...item,
          name: override.name,
          category: override.category,
          categoryLabel: override.categoryLabel,
          priceNumber: override.priceNumber,
          priceText: override.priceText,
          stock: override.stock,
          isOutOfStock: override.stock <= 0,
          badge,
          ...deriveTagFlags(badge, item),
          image: override.image || item.image,
          sourceUrl: override.sourceUrl || item.sourceUrl || `lh://product/${override.id}`,
        });
      } else {
        synced.push(item);
      }
    }

    for (const p of dbProducts) {
      if (seenIds.has(p.id) || p.isDeleted) continue;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) continue;
      const badge = p.badge || 'NEW';
      synced.unshift({
        id: p.id,
        name: p.name,
        category: p.category,
        categoryLabel: p.categoryLabel,
        priceNumber: p.priceNumber,
        priceText: p.priceText,
        stock: p.stock,
        isOutOfStock: p.stock <= 0,
        badge,
        ...deriveTagFlags(badge, {}),
        image: p.image,
        sourceUrl: p.sourceUrl || `lh://product/${p.id}`,
      });
    }

    merged = synced;
  } catch (syncErr) {
    console.error('Lỗi đồng bộ bảng Product (dùng tạm dữ liệu gốc):', syncErr.message);
  }
  return merged;
};

const loadCategoryPool = async (categoryKey, forceRefresh = false) => {
  const catObj = CORE_CATEGORIES.find((c) => c.key === categoryKey) || CORE_CATEGORIES[0];
  const cacheKey = `pool:${catObj.key}`;
  const cached = cacheStore.get(cacheKey);
  const ttl = cached?.isEmpty ? EMPTY_BACKOFF_MS : CACHE_TTL_MS;

  if (!forceRefresh && cached && Date.now() - cached.ts < ttl) {
    return { ...cached.data, fromCache: true };
  }

  // Chống cache stampede: gộp nhiều request đồng thời vào cùng 1 promise
  if (!forceRefresh && inFlightPools.has(cacheKey)) {
    return inFlightPools.get(cacheKey);
  }

  const fetchPromise = (async () => {
    let products = [];
    try {
      if (catObj.key === 'all') {
        products = await tryFetchWooStoreApi([1, 2]);

        if (products.length < MIN_ALL_PRODUCTS) {
          const tasks = [];
          for (let p = 1; p <= 8; p += 1) {
            tasks.push({
              url:
                p === 1
                  ? `${BASE_URL}/danh-muc-san-pham/san-pham/banh-kem/`
                  : `${BASE_URL}/danh-muc-san-pham/san-pham/banh-kem/page/${p}/`,
              categoryKey: 'banh-kem',
              categoryLabel: 'Bánh Kem',
            });
          }

          for (let p = 1; p <= 3; p += 1) {
            tasks.push({
              url:
                p === 1
                  ? `${BASE_URL}/danh-muc-san-pham/san-pham/banh-bap/`
                  : `${BASE_URL}/danh-muc-san-pham/san-pham/banh-bap/page/${p}/`,
              categoryKey: 'banh-bap',
              categoryLabel: 'Bánh Bắp',
            });
          }

          const extraCats = CORE_CATEGORIES.filter(
            (c) => !['all', 'banh-kem', 'banh-bap'].includes(c.key)
          );
          extraCats.forEach((cat) => {
            tasks.push({ url: cat.url, categoryKey: cat.key, categoryLabel: cat.label });
            tasks.push({ url: `${cat.url}page/2/`, categoryKey: cat.key, categoryLabel: cat.label });
          });

          const htmlProducts = await crawlUrlBatch(tasks, 160);
          const seen = new Set(products.map((p) => p.sourceUrl));
          htmlProducts.forEach((p) => {
            if (!seen.has(p.sourceUrl)) {
              seen.add(p.sourceUrl);
              products.push(p);
            }
          });
        }
      } else {
        const maxPages = catObj.key === 'banh-kem' ? 6 : 3;
        const tasks = [];
        for (let p = 1; p <= maxPages; p += 1) {
          tasks.push({
            url: p === 1 ? catObj.url : `${catObj.url}page/${p}/`,
            categoryKey: catObj.key,
            categoryLabel: catObj.label,
          });
        }
        products = await crawlUrlBatch(tasks, 120);
      }
    } catch (err) {
      console.warn(`[Crawler] Lỗi tải danh mục ${catObj.key}:`, err.message);
    }

    // Nếu crawl lỗi/rỗng trên cloud -> ưu tiên trả về stale cache nếu có
    if (products.length === 0 && cached?.data?.products?.length > 0) {
      setCacheBounded(cacheKey, { ts: Date.now(), data: cached.data, isEmpty: false });
      return { ...cached.data, fromCache: true };
    }

    const data = {
      category: catObj.key,
      categoryLabel: catObj.label,
      products,
      crawledAt: new Date().toISOString(),
    };

    setCacheBounded(cacheKey, { ts: Date.now(), data, isEmpty: products.length === 0 });
    return { ...data, fromCache: false };
  })();

  inFlightPools.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightPools.delete(cacheKey);
  }
};

const getCategories = async () => CORE_CATEGORIES.map(({ key, label }) => ({ key, label }));

// Lấy danh sách nổi bật cho Trang chủ: Hot, Khuyến mãi, Bánh mới (có đồng bộ bảng Product)
const getHomeHighlights = async (forceRefresh = false) => {
  const pool = await loadCategoryPool('all', forceRefresh);
  const all = await syncProductsWithDb(pool.products, 'all');

  // Ưu tiên đưa bánh còn hàng lên trước ở Trang chủ
  const sortInStockFirst = (list) =>
    [...list].sort((a, b) => Number(a.isOutOfStock) - Number(b.isOutOfStock));

  const hotProducts = sortInStockFirst(all.filter((p) => p.isHot)).slice(0, 8);
  const saleProducts = sortInStockFirst(all.filter((p) => p.isSale)).slice(0, 8);
  const newProducts = sortInStockFirst(all.filter((p) => p.isNew)).slice(0, 8);

  return {
    totalCatalogCount: all.length,
    hotProducts,
    saleProducts,
    newProducts,
    crawledAt: pool.crawledAt,
    fromCache: pool.fromCache,
  };
};

// Lấy danh sách cho Trang Sản phẩm (hỗ trợ lọc danh mục, tag, còn hàng, tìm kiếm, sắp xếp & phân trang)
const crawlProducts = async ({
  category = 'all',
  page = 1,
  limit = 12,
  search = '',
  tag = 'all', // 'all' | 'hot' | 'sale' | 'new'
  inStockOnly = false,
  sort = 'default', // 'default' | 'price_asc' | 'price_desc'
  forceRefresh = false,
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(300, Math.max(4, Number(limit) || 12));
  const trimmedSearch = cleanText(search).toLowerCase();

  const targetCategory = trimmedSearch || tag !== 'all' ? 'all' : category;
  const pool = await loadCategoryPool(targetCategory, forceRefresh);

  // Đồng bộ sản phẩm thêm mới / sửa / xóa / cập nhật tồn kho từ trang Admin
  const merged = await syncProductsWithDb(pool.products, category);

  let filtered = merged;

  if (category !== 'all') {
    filtered = filtered.filter((p) => p.category === category);
  }
  if (trimmedSearch) {
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(trimmedSearch) ||
        (p.categoryLabel || '').toLowerCase().includes(trimmedSearch)
    );
  }
  if (tag === 'hot') filtered = filtered.filter((p) => p.isHot);
  if (tag === 'sale') filtered = filtered.filter((p) => p.isSale);
  if (tag === 'new') filtered = filtered.filter((p) => p.isNew);
  if (inStockOnly) filtered = filtered.filter((p) => !p.isOutOfStock);

  // Luôn đưa bánh còn hàng lên đầu, bánh hết hàng tự động dịch chuyển xuống cuối trang
  filtered.sort((a, b) => {
    const stockDiff = Number(a.isOutOfStock) - Number(b.isOutOfStock);
    if (stockDiff !== 0) return stockDiff;

    if (sort === 'price_asc') {
      return (a.priceNumber || 0) - (b.priceNumber || 0);
    }
    if (sort === 'price_desc') {
      return (b.priceNumber || 0) - (a.priceNumber || 0);
    }
    return 0;
  });

  const totalProducts = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalProducts / safeLimit));
  const clampedPage = Math.min(safePage, totalPages);
  const start = (clampedPage - 1) * safeLimit;
  const pagedProducts = filtered.slice(start, start + safeLimit);

  return {
    category,
    categoryLabel: pool.categoryLabel,
    page: clampedPage,
    limit: safeLimit,
    totalProducts,
    totalPages,
    hasNextPage: clampedPage < totalPages,
    products: pagedProducts,
    crawledAt: pool.crawledAt,
    fromCache: pool.fromCache,
  };
};

const getRelatedProducts = async (currentUrl, categoryKey = 'all', limit = 8) => {
  try {
    const pool = await loadCategoryPool('all', false);
    const synced = await syncProductsWithDb(pool.products, 'all');
    const candidates = synced.filter((p) => p.sourceUrl !== currentUrl);

    const sameCategory = candidates.filter(
      (p) => categoryKey && categoryKey !== 'all' && p.category === categoryKey
    );
    const others = candidates.filter(
      (p) => !(categoryKey && categoryKey !== 'all' && p.category === categoryKey)
    );

    const sortInStockFirst = (list) =>
      [...list].sort((a, b) => Number(a.isOutOfStock) - Number(b.isOutOfStock));

    return [...sortInStockFirst(sameCategory), ...sortInStockFirst(others)].slice(0, limit);
  } catch (_) {
    return [];
  }
};

const crawlProductDetail = async (productUrl, categoryKey = 'all') => {
  if (!productUrl || typeof productUrl !== 'string') {
    const err = new Error('Đường dẫn sản phẩm không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  // Hỗ trợ xem chi tiết sản phẩm nội bộ do Admin tạo (sourceUrl: lh://product/<id>)
  if (productUrl.startsWith('lh://product/')) {
    const prodId = productUrl.slice('lh://product/'.length);
    const dbProd = await prisma.product.findUnique({ where: { id: prodId } });
    if (!dbProd || dbProd.isDeleted) {
      const err = new Error('Không tìm thấy sản phẩm này.');
      err.statusCode = 404;
      throw err;
    }
    const relatedProducts = await getRelatedProducts(productUrl, dbProd.category || categoryKey, 8);
    return {
      id: dbProd.id,
      name: dbProd.name,
      priceText: dbProd.priceText,
      priceNumber: dbProd.priceNumber,
      stock: dbProd.stock,
      isOutOfStock: dbProd.stock <= 0,
      badge: dbProd.badge || '',
      description:
        'Cốt bánh bông lan mềm ẩm kết hợp lớp kem tươi béo nhẹ, được chế biến mới mỗi ngày theo tiêu chuẩn chất lượng của LH Bakery.',
      images: dbProd.image ? [dbProd.image] : [],
      variants: [],
      sourceUrl: dbProd.sourceUrl || productUrl,
      crawledAt: new Date().toISOString(),
      relatedProducts,
    };
  }

  // Kiểm tra chống SSRF chặt chẽ bằng URL parser
  let parsedUrl;
  try {
    parsedUrl = new URL(productUrl);
  } catch (_) {
    const err = new Error('Đường dẫn sản phẩm không hợp lệ.');
    err.statusCode = 400;
    throw err;
  }
  if (
    parsedUrl.protocol !== 'https:' ||
    parsedUrl.hostname !== 'givralbakery.com.vn' ||
    parsedUrl.username ||
    parsedUrl.password
  ) {
    const err = new Error('Đường dẫn sản phẩm không thuộc tên miền hợp lệ.');
    err.statusCode = 400;
    throw err;
  }

  const canonicalUrl = `${parsedUrl.origin}${parsedUrl.pathname}`;
  const cacheKey = `detail:${canonicalUrl}`;
  const cached = cacheStore.get(cacheKey);

  const applyDbOverrideToDetail = async (baseDetail) => {
    try {
      const dbOverride = await prisma.product.findFirst({
        where: {
          OR: [
            { sourceUrl: canonicalUrl },
            { sourceUrl: productUrl },
            ...(baseDetail.name ? [{ name: baseDetail.name }] : []),
          ],
        },
      });
      if (dbOverride && !dbOverride.isDeleted) {
        return {
          ...baseDetail,
          id: dbOverride.id,
          name: dbOverride.name,
          priceNumber: dbOverride.priceNumber,
          priceText: dbOverride.priceText,
          stock: dbOverride.stock,
          isOutOfStock: dbOverride.stock <= 0,
          badge: dbOverride.badge || baseDetail.badge,
        };
      }
    } catch (_) {
      // ignore override failure
    }
    return baseDetail;
  };

  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    const [mergedDetail, relatedProducts] = await Promise.all([
      applyDbOverrideToDetail(cached.data),
      getRelatedProducts(canonicalUrl, categoryKey, 8),
    ]);
    return { ...mergedDetail, relatedProducts };
  }

  const response = await httpClient.get(canonicalUrl, { maxRedirects: 3 });
  const $ = cheerio.load(response.data);

  const name = cleanText($('h1').first().text());
  const rawPrice = cleanText(
    $('.summary .price ins .amount, .summary .price .amount, .summary .price, .product-price')
      .first()
      .text()
  );

  const resolved = resolveCakePrice(rawPrice, canonicalUrl);
  const stock = generateCakeStock(canonicalUrl);
  const promo = resolvePromoMeta(canonicalUrl, resolved.priceNumber, '', categoryKey);

  const description = cleanText(
    $(
      '#tab-description, .woocommerce-product-details__short-description, .product-description, .description'
    )
      .first()
      .text()
  );

  const sku = cleanText($('.sku, [class*="sku"]').first().text());

  const gallerySet = new Set();
  $('.woocommerce-product-gallery img, .product-gallery img, .product-images img, .wp-post-image').each(
    (_, img) => {
      const src = toAbsoluteUrl($(img).attr('data-large_image')) || extractImageSrc($(img));
      if (src) gallerySet.add(src);
    }
  );

  const variants = [];
  $('select[name^="attribute_"] option, select option').each((_, opt) => {
    const val = cleanText($(opt).text());
    if (val && val.length < 40 && !/chọn|select|mặc định/i.test(val)) {
      variants.push(val);
    }
  });

  const detail = {
    name,
    priceText: resolved.priceText,
    priceNumber: resolved.priceNumber,
    isGeneratedPrice: resolved.isGeneratedPrice,
    stock,
    isOutOfStock: stock === 0,
    ...promo,
    sku,
    description:
      description ||
      'Cốt bánh bông lan mềm ẩm kết hợp lớp kem tươi béo nhẹ, được chế biến mới mỗi ngày theo tiêu chuẩn chất lượng của LH Bakery.',
    images: Array.from(gallerySet).slice(0, 6),
    variants: Array.from(new Set(variants)).slice(0, 8),
    sourceUrl: canonicalUrl,
    crawledAt: new Date().toISOString(),
  };

  setCacheBounded(cacheKey, { ts: Date.now(), data: detail });
  const [mergedDetail, relatedProducts] = await Promise.all([
    applyDbOverrideToDetail(detail),
    getRelatedProducts(canonicalUrl, categoryKey, 8),
  ]);
  return { ...mergedDetail, relatedProducts };
};

const debugCrawl = async () => {
  const pool = await loadCategoryPool('all', true);
  return {
    totalProductsCrawled: pool.products.length,
    hotCount: pool.products.filter((p) => p.isHot).length,
    saleCount: pool.products.filter((p) => p.isSale).length,
    newCount: pool.products.filter((p) => p.isNew).length,
    sampleProducts: pool.products.slice(0, 5),
    crawledAt: pool.crawledAt,
  };
};

module.exports = {
  getCategories,
  getHomeHighlights,
  crawlProducts,
  crawlProductDetail,
  debugCrawl,
};