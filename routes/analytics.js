const express = require("express");
const router = express.Router();
const analyticsController = require("../controllers/analyticsController");

router.get("/overview", analyticsController.getOverview);
router.get("/heatmap", analyticsController.getHeatmap);
router.get("/network", analyticsController.getNetwork);
router.get("/stages", analyticsController.getStageStats);
router.get("/trend", analyticsController.getTrend);
router.get("/company/:companyId", analyticsController.getPerformance);
router.get("/dashboard", analyticsController.getDashboard);
router.get("/fulfillment-rate", analyticsController.getFulfillmentRate);
router.get("/credit-distribution", analyticsController.getCreditDist);
router.get("/anomaly-stats", analyticsController.getAnomalyStatistics);
router.get("/credit-risk", analyticsController.getCreditRisk);

module.exports = router;
