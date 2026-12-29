import axiosClient from './axiosClient';

export const adminApi = {
  getProducts: () => axiosClient.get('/admin/products'),
  createProduct: (payload) => axiosClient.post('/admin/products', payload),
  updateProduct: (id, payload) => axiosClient.put(`/admin/products/${id}`, payload),
  updateStock: (id, stock, fallbackProduct) =>
    axiosClient.patch(`/admin/products/${id}/stock`, { stock, fallbackProduct }),
  deleteProduct: (id, fallbackProduct) =>
    axiosClient.delete(`/admin/products/${id}`, { data: fallbackProduct }),

  getCustomOrders: () => axiosClient.get('/admin/custom-orders'),
  reviewCustomOrder: (id, payload) =>
    axiosClient.post(`/admin/custom-orders/${id}/review`, payload),

  // Quản lý đơn hàng, thanh toán & thống kê doanh thu
  getOrders: () => axiosClient.get('/admin/orders'),
  confirmBankTransfer: (id) => axiosClient.post(`/admin/orders/${id}/confirm-bank`),
  updateOrderShipping: (id, status, cancelReason) =>
    axiosClient.patch(`/admin/orders/${id}/shipping`, { status, cancelReason }),
  confirmCodPayment: (id, received) =>
    axiosClient.post(`/admin/orders/${id}/confirm-cod-payment`, { received }),
  getRevenueStats: () => axiosClient.get('/admin/revenue'),
  getRevenueForecast: () => axiosClient.post('/admin/revenue/forecast'),

  // Duyệt bình luận bị AI gắn cờ & phản hồi bình luận mới nhất
  getModerationReviews: () => axiosClient.get('/admin/reviews'),
  toggleReviewLike: (id, liked) => axiosClient.patch(`/admin/reviews/${id}/like`, { liked }),
  replyToReview: (id, reply) => axiosClient.post(`/admin/reviews/${id}/reply`, { reply }),
  deleteReviewReply: (id) => axiosClient.delete(`/admin/reviews/${id}/reply`),
  approveReview: (id) => axiosClient.post(`/admin/reviews/${id}/approve`),
  deleteModerationReview: (id) => axiosClient.delete(`/admin/reviews/${id}`),

  // Cấu hình Minigame, Voucher & Banner Lễ hội
  getMinigameConfig: () => axiosClient.get('/admin/minigame-config'),
  saveMinigameConfig: (payload) => axiosClient.put('/admin/minigame-config', payload),
  resetMinigameConfig: () => axiosClient.post('/admin/minigame-config/reset'),

  getVouchers: (params = {}) => axiosClient.get('/admin/vouchers', { params }),
  createVoucherCampaign: (payload) => axiosClient.post('/admin/voucher-campaigns', payload),
  updateVoucherCampaign: (id, payload) =>
    axiosClient.put(`/admin/voucher-campaigns/${id}`, payload),
  deleteVoucherCampaign: (id) => axiosClient.delete(`/admin/voucher-campaigns/${id}`),
  distributeVouchers: (payload) => axiosClient.post('/admin/vouchers/distribute', payload),
  revokeVoucher: (id) => axiosClient.delete(`/admin/vouchers/${id}`),

  getBannerConfig: () => axiosClient.get('/admin/banner-config'),
  saveBannerConfig: (payload) => axiosClient.put('/admin/banner-config', payload),
  resetBannerConfig: () => axiosClient.post('/admin/banner-config/reset'),
};
