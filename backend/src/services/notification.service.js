const prisma = require('../config/database');

const getUserNotifications = async (userId) => {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.notification.count({
      where: { userId, isRead: false },
    }),
  ]);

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