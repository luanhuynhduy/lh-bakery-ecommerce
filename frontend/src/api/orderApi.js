import axiosClient from './axiosClient';

export const orderApi = {
  createOrder: (payload) => axiosClient.post('/orders', payload),
  getMyOrders: () => axiosClient.get('/orders/my-orders'),
  getAccountSummary: () => axiosClient.get('/orders/account-summary'),
  confirmReceived: (id) => axiosClient.post(`/orders/${id}/confirm-received`),
  cancelOrder: (id, reason) => axiosClient.post(`/orders/${id}/cancel`, { reason }),
  reviewOrder: (id, payload) => axiosClient.post(`/orders/${id}/review`, payload),
  redeemPoints: () => axiosClient.post('/orders/redeem-points'),
  getVoucherCampaigns: () => axiosClient.get('/orders/voucher-campaigns'),
  claimVoucher: (payload) => axiosClient.post('/orders/claim-voucher', payload),
};