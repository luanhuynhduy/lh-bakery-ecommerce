// backend/src/controllers/product.controller.js
const crawlerService = require('../services/crawler.service');

const getCategories = async (_, res) => {
  try {
    const categories = await crawlerService.getCategories();
    return res.json({ categories });
  } catch (err) {
    console.error('Get categories error:', err.message);
    return res.json({ categories: [{ key: 'all', label: 'Tất cả bánh' }] });
  }
};

const getHighlights = async (req, res) => {
  try {
    const { refresh = 'false' } = req.query;
    const allowRefresh = refresh === 'true' && req.user?.role === 'ADMIN';
    const data = await crawlerService.getHomeHighlights(allowRefresh);
    return res.json(data);
  } catch (err) {
    console.error('Highlights error:', err.message);
    return res.status(502).json({ message: 'Không thể tải danh sách bánh nổi bật.' });
  }
};

const getProducts = async (req, res) => {
  try {
    const {
      category = 'all',
      page = 1,
      limit = 12,
      search = '',
      tag = 'all',
      inStockOnly = 'false',
      sort = 'default',
      refresh = 'false',
    } = req.query;

    const allowRefresh = refresh === 'true' && req.user?.role === 'ADMIN';
    const data = await crawlerService.crawlProducts({
      category,
      page: Number(page) || 1,
      limit: Number(limit) || 12,
      search,
      tag,
      inStockOnly: inStockOnly === 'true',
      sort,
      forceRefresh: allowRefresh,
    });
    return res.json(data);
  } catch (err) {
    console.error('Crawl products error:', err.message);
    return res.status(502).json({
      message: 'Không thể đồng bộ danh sách bánh lúc này. Vui lòng thử lại sau ít giây.',
    });
  }
};

const getProductDetail = async (req, res) => {
  try {
    const { url, category = 'all' } = req.query;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ message: 'Thiếu đường dẫn sản phẩm hợp lệ.' });
    }
    const detail = await crawlerService.crawlProductDetail(url, category);
    return res.json({ product: detail });
  } catch (err) {
    console.error('Crawl detail error:', err.message);
    return res.status(err.statusCode || 502).json({
      message: err.message || 'Không thể tải chi tiết chiếc bánh này.',
    });
  }
};

const debugCrawler = async (_, res) => {
  try {
    const info = await crawlerService.debugCrawl();
    return res.json(info);
  } catch (err) {
    return res.status(500).json({ error: err.message, status: err.response?.status });
  }
};

module.exports = {
  getCategories,
  getHighlights,
  getProducts,
  getProductDetail,
  debugCrawler,
};