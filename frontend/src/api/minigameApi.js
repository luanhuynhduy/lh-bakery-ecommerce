import axiosClient from './axiosClient';

export const minigameApi = {
  getStatus: () => axiosClient.get('/minigames/status'),
  playLuckyDraw: () => axiosClient.post('/minigames/lucky-draw'),
  playLuckyWheel: () => axiosClient.post('/minigames/lucky-wheel'),
  playScratchCard: () => axiosClient.post('/minigames/scratch-card'),
  playCoinShake: () => axiosClient.post('/minigames/coin-shake'),
  playCakePuzzle: () => axiosClient.post('/minigames/cake-puzzle'),
  resetCooldown: () => axiosClient.post('/minigames/reset-cooldown'),
};
