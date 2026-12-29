// backend/src/routes/admin.routes.js
const express = require('express');
const adminController = require('../controllers/admin.controller');
const { authenticateJWT, requireAdmin } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticateJWT, requireAdmin);

router.get('/products', adminController.getProducts);
router.post('/products', adminController.createProduct);
router.put('/products/:id', adminController.updateProduct);
router.patch('/products/:id/stock', adminController.updateStock);
router.delete('/products/:id', adminController.deleteProduct);

router.get('/custom-orders', adminController.getCustomOrders);
router.post('/custom-orders/:id/review', adminController.reviewCustomOrder);

router.get('/orders', adminController.getAllOrders);
router.post('/orders/:id/confirm-bank', adminController.confirmBankTransfer);
router.patch('/orders/:id/shipping', adminController.updateOrderShippingStatus);
router.post('/orders/:id/confirm-cod-payment', adminController.confirmCodPayment);
router.get('/revenue', adminController.getRevenueStats);
router.post('/revenue/forecast', adminController.getRevenueForecast);

router.get('/reviews', adminController.getModerationReviews);
router.patch('/reviews/:id/like', adminController.toggleReviewLike);
router.post('/reviews/:id/reply', adminController.replyToReview);
router.delete('/reviews/:id/reply', adminController.deleteReviewReply);
router.post('/reviews/:id/approve', adminController.approveReview);
router.delete('/reviews/:id', adminController.deleteReview);

// Cấu hình Minigame, Voucher & Banner Lễ hội
router.get('/minigame-config', adminController.getMinigameConfig);
router.put('/minigame-config', adminController.saveMinigameConfig);
router.post('/minigame-config/reset', adminController.resetMinigameConfig);

router.get('/vouchers', adminController.getAdminVouchers);
router.post('/voucher-campaigns', adminController.createVoucherCampaign);
router.put('/voucher-campaigns/:id', adminController.updateVoucherCampaign);
router.delete('/voucher-campaigns/:id', adminController.deleteVoucherCampaign);
router.post('/vouchers/distribute', adminController.distributeVouchers);
router.delete('/vouchers/:id', adminController.revokeVoucher);

router.get('/banner-config', adminController.getBannerConfig);
router.put('/banner-config', adminController.saveBannerConfig);
router.post('/banner-config/reset', adminController.resetBannerConfig);

module.exports = router;