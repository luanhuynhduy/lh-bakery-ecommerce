// frontend/src/api/axiosClient.js
import axios from 'axios';

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' },
});

axiosClient.interceptors.request.use((config) => {
  const url = config.url || '';
  const isAdminRequest =
    Boolean(config._useAdminToken) || url.startsWith('/admin') || url.startsWith('admin/');

  const token = isAdminRequest
    ? sessionStorage.getItem('admin_access_token')
    : localStorage.getItem('access_token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default axiosClient;