// backend/src/controllers/minigame.controller.js
const minigameService = require('../services/minigame.service');

const getStatus = async (req, res) => {
  try {
    const data = await minigameService.getStatus(req.user.id);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ message: 'Không thể tải trạng thái Minigame.' });
  }
};

const playLuckyDraw = async (req, res) => {
  try {
    const result = await minigameService.playLuckyDraw(req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const playLuckyWheel = async (req, res) => {
  try {
    const result = await minigameService.playLuckyWheel(req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const playScratchCard = async (req, res) => {
  try {
    const result = await minigameService.playScratchCard(req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

module.exports = { getStatus, playLuckyDraw, playLuckyWheel, playScratchCard };