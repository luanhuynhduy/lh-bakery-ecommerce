const express = require('express');
const simulatorController = require('../controllers/simulator.controller');
const { authenticateJWT, requireAdmin } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticateJWT, requireAdmin);

router.get('/status', simulatorController.getStatus);
router.post('/run', simulatorController.runSimulation);
router.post('/reset', simulatorController.resetSimulation);

module.exports = router;
