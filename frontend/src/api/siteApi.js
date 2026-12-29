import axiosClient from './axiosClient';

export const siteApi = {
  getBanners: () => axiosClient.get('/site/banners'),
};
