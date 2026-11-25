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
};