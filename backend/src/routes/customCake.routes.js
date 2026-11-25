const express = require('express');
const customCakeController = require('../controllers/customCake.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

router.post('/', authenticateJWT, customCakeController.createOrder);
router.get('/my-orders', authenticateJWT, customCakeController.getMyOrders);
router.post('/:id/respond', authenticateJWT, customCakeController.respondToQuote);

module.exports = router;