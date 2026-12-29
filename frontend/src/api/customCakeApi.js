import axiosClient from './axiosClient';

export const customCakeApi = {
  createOrder: (payload) => axiosClient.post('/custom-cakes', payload),
  getMyOrders: () => axiosClient.get('/custom-cakes/my-orders'),
  respondToQuote: (id, action, payload = {}) =>
    axiosClient.post(`/custom-cakes/${id}/respond`, { action, ...payload }),
};
