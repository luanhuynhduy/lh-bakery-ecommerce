// frontend/src/api/notificationApi.js
import axiosClient from './axiosClient';

export const notificationApi = {
  getNotifications: () => axiosClient.get('/notifications'),
  markAsRead: (id) => axiosClient.patch(`/notifications/${id}/read`),
  markAllAsRead: () => axiosClient.patch('/notifications/read-all'),
};