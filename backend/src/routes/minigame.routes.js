// backend/src/routes/minigame.routes.js
const express = require('express');
const minigameController = require('../controllers/minigame.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/status', authenticateJWT, minigameController.getStatus);
router.post('/lucky-draw', authenticateJWT, minigameController.playLuckyDraw);
router.post('/lucky-wheel', authenticateJWT, minigameController.playLuckyWheel);
router.post('/scratch-card', authenticateJWT, minigameController.playScratchCard);
router.post('/coin-shake', authenticateJWT, minigameController.playCoinShake);
router.post('/cake-puzzle', authenticateJWT, minigameController.playCakePuzzle);
router.post('/reset-cooldown', authenticateJWT, minigameController.resetCooldowns);

module.exports = router;
