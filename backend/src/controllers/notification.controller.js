// backend/src/controllers/notification.controller.js
const notificationService = require('../services/notification.service');

const getNotifications = async (req, res) => {
  try {
    const data = await notificationService.getUserNotifications(req.user.id);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ message: 'Không thể tải thông báo.' });
  }
};

const markRead = async (req, res) => {
  try {
    const result = await notificationService.markAsRead(req.params.id, req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ message: 'Không thể cập nhật thông báo.' });
  }
};

const markAllRead = async (req, res) => {
  try {
    const result = await notificationService.markAllAsRead(req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ message: 'Không thể cập nhật thông báo.' });
  }
};

module.exports = { getNotifications, markRead, markAllRead };