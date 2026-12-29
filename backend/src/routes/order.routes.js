const express = require('express');
const orderController = require('../controllers/order.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

router.post('/', authenticateJWT, orderController.createOrder);
router.get('/my-orders', authenticateJWT, orderController.getMyOrders);
router.get('/account-summary', authenticateJWT, orderController.getAccountSummary);
router.post('/:id/confirm-received', authenticateJWT, orderController.confirmReceived);
router.post('/:id/cancel', authenticateJWT, orderController.cancelOrder);
router.post('/:id/review', authenticateJWT, orderController.reviewOrder);
router.post('/redeem-points', authenticateJWT, orderController.redeemPoints);
router.get('/voucher-campaigns', authenticateJWT, orderController.getVoucherCampaigns);
router.post('/claim-voucher', authenticateJWT, orderController.claimVoucher);

module.exports = router;