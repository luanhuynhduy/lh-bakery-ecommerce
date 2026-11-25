// backend/src/routes/notification.routes.js
const express = require('express');
const notificationController = require('../controllers/notification.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticateJWT, notificationController.getNotifications);
router.patch('/read-all', authenticateJWT, notificationController.markAllRead);
router.patch('/:id/read', authenticateJWT, notificationController.markRead);

module.exports = router;