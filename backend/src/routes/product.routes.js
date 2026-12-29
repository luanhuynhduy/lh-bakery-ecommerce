const express = require('express');
const productController = require('../controllers/product.controller');
const reviewController = require('../controllers/review.controller');
const { authenticateJWT, requireAdmin, optionalAuthenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/categories', productController.getCategories);
router.get('/highlights', optionalAuthenticateJWT, productController.getHighlights);
router.get('/debug', authenticateJWT, requireAdmin, productController.debugCrawler);
router.get('/detail', productController.getProductDetail);

// Bình luận & Đánh giá sản phẩm (lưu PostgreSQL)
router.get('/reviews', optionalAuthenticateJWT, reviewController.getReviews);
router.post('/reviews', authenticateJWT, reviewController.addReview);
router.delete('/reviews/:id', authenticateJWT, reviewController.removeReview);

router.get('/', optionalAuthenticateJWT, productController.getProducts);

module.exports = router;