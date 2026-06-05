const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');

router.get('/overview', analyticsController.getOverview);
router.get('/heatmap', analyticsController.getHeatmap);
router.get('/network', analyticsController.getNetwork);
router.get('/stages', analyticsController.getStageStats);
router.get('/trend', analyticsController.getTrend);
router.get('/company/:companyId', analyticsController.getPerformance);
router.get('/dashboard', analyticsController.getDashboard);

module.exports = router;
