import axiosClient from './axiosClient';

export const authApi = {
  register: (payload) => axiosClient.post('/auth/register', payload),
  login: (payload) => axiosClient.post('/auth/login', payload),
  googleFirebaseLogin: (idToken) => axiosClient.post('/auth/google-firebase', { idToken }),
  forgotPassword: (email) => axiosClient.post('/auth/forgot-password', { email }),
  resetPassword: (payload) => axiosClient.post('/auth/reset-password', payload),
  getMe: () => axiosClient.get('/auth/me'),
  getAdminMe: () => axiosClient.get('/auth/me', { _useAdminToken: true }),
};