const simulatorService = require('../services/simulator.service');

const getStatus = async (req, res) => {
  try {
    const data = await simulatorService.getStatus();
    return res.json(data);
  } catch (err) {
    console.error('Simulator status error:', err);
    return res.status(500).json({ message: 'Không thể tải trạng thái giả lập.' });
  }
};

const runSimulation = async (req, res) => {
  try {
    const { orderCount, minReviewsPerCake } = req.body || {};
    const data = await simulatorService.runSimulation({ orderCount, minReviewsPerCake });
    return res.status(201).json(data);
  } catch (err) {
    console.error('Run simulation error:', err);
    return res
      .status(err.statusCode || 500)
      .json({ message: err.message || 'Không thể chạy giả lập.' });
  }
};

const resetSimulation = async (req, res) => {
  try {
    const data = await simulatorService.resetSimulation();
    return res.json(data);
  } catch (err) {
    console.error('Reset simulation error:', err);
    return res.status(500).json({ message: 'Không thể xóa dữ liệu giả lập.' });
  }
};

module.exports = {
  getStatus,
  runSimulation,
  resetSimulation,
};
