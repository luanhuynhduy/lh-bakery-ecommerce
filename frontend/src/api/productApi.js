import axiosClient from './axiosClient';

// Nhận diện người dùng vừa nhấn F5 hoặc nút tải lại trên trình duyệt
let shouldForceRefreshOnce =
  typeof window !== 'undefined' &&
  window.performance?.getEntriesByType?.('navigation')?.[0]?.type === 'reload';

const consumeReloadRefresh = () => {
  if (!shouldForceRefreshOnce) return false;
  shouldForceRefreshOnce = false;
  return true;
};

export const productApi = {
  getCategories: () => axiosClient.get('/products/categories'),
  getHighlights: (refresh = false) => {
    const shouldRefresh = Boolean(refresh) || consumeReloadRefresh();
    return axiosClient.get('/products/highlights', {
      params: { refresh: shouldRefresh ? 'true' : 'false' },
    });
  },
  getProducts: (params = {}) => {
    const shouldRefresh =
      params.refresh === true || params.refresh === 'true' || consumeReloadRefresh();
    return axiosClient.get('/products', {
      params: { ...params, refresh: shouldRefresh ? 'true' : 'false' },
    });
  },
  getProductDetail: (url, category = 'all') =>
    axiosClient.get('/products/detail', { params: { url, category } }),
  getReviews: (url, config = {}) => axiosClient.get('/products/reviews', { ...config, params: { url } }),
  createReview: (payload, config = {}) => axiosClient.post('/products/reviews', payload, config),
  deleteReview: (id, config = {}) => axiosClient.delete(`/products/reviews/${id}`, config),
};