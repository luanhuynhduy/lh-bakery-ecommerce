// backend/src/routes/minigame.routes.js
const express = require('express');
const minigameController = require('../controllers/minigame.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/status', authenticateJWT, minigameController.getStatus);
router.post('/lucky-draw', authenticateJWT, minigameController.playLuckyDraw);
router.post('/lucky-wheel', authenticateJWT, minigameController.playLuckyWheel);
router.post('/scratch-card', authenticateJWT, minigameController.playScratchCard);

module.exports = router;