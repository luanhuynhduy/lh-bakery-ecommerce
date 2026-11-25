const prisma = require('../config/database');

const getUserNotifications = async (userId) => {
  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return { unreadCount, notifications };
};

const markAsRead = async (notificationId, userId) => {
  await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  });
  return { message: 'Đã đánh dấu đã đọc.' };
};

const markAllAsRead = async (userId) => {
  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return { message: 'Đã đọc tất cả thông báo.' };
};

module.exports = {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
};