import axiosClient from './axiosClient';

export const simulatorApi = {
  getStatus: () => axiosClient.get('/simulator/status', { _useAdminToken: true }),
  runSimulation: (payload) => axiosClient.post('/simulator/run', payload, { _useAdminToken: true }),
  resetSimulation: () => axiosClient.post('/simulator/reset', {}, { _useAdminToken: true }),
};
