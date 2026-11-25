import axiosClient from './axiosClient';

export const customCakeApi = {
  createOrder: (payload) => axiosClient.post('/custom-cakes', payload),
  getMyOrders: () => axiosClient.get('/custom-cakes/my-orders'),
  // Ví dụ nếu createOrder đang gọi axiosClient.post('/custom-cakes', payload)
respondToQuote: (id, action) =>
  axiosClient.post(`/custom-cakes/${id}/respond`, { action }),
};
