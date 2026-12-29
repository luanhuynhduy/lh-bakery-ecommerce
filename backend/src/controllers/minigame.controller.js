// backend/src/controllers/minigame.controller.js
const prisma = require('../config/database');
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

const playCoinShake = async (req, res) => {
  try {
    const result = await minigameService.playCoinShake(req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const playCakePuzzle = async (req, res) => {
  try {
    const result = await minigameService.playCakePuzzle(req.user.id);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const resetCooldowns = async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { role: true },
      });
      if (!dbUser || dbUser.role !== 'ADMIN') {
        return res.status(403).json({
          message: 'Tính năng đặt lại lượt chơi chỉ dành cho Quản trị viên trên môi trường chính thức.',
        });
      }
    }
    const targetUserId = req.body?.userId || req.user.id;
    const data = await minigameService.resetCooldowns(targetUserId);
    return res.json({ message: 'Đã đặt lại thời gian chờ tất cả Minigame.', ...data });
  } catch (err) {
    return res.status(500).json({ message: 'Không thể đặt lại thời gian Minigame.' });
  }
};

module.exports = {
  getStatus,
  playLuckyDraw,
  playLuckyWheel,
  playScratchCard,
  playCoinShake,
  playCakePuzzle,
  resetCooldowns,
};
