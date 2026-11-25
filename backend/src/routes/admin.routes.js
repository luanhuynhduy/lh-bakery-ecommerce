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

module.exports = router;