const express = require('express');
const siteConfigService = require('../services/siteConfig.service');

const router = express.Router();

router.get('/banners', async (_req, res) => {
  try {
    const config = await siteConfigService.getBannerConfig();
    return res.json({ config });
  } catch (err) {
    console.error('Get public banners error:', err);
    return res.json({ config: siteConfigService.DEFAULT_BANNER_CONFIG });
  }
});

module.exports = router;
