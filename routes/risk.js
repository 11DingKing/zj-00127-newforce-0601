const express = require("express");
const router = express.Router();
const riskController = require("../controllers/riskController");

router.post("/anomalies", riskController.recordAnomalyHandler);
router.post(
  "/anomalies/:anomalyId/resolve",
  riskController.resolveAnomalyHandler,
);
router.get(
  "/company/:companyId/anomalies",
  riskController.getCompanyAnomaliesHandler,
);
router.get(
  "/order/:orderId/anomalies",
  riskController.getOrderAnomaliesHandler,
);
router.get("/observation-list", riskController.getObservationListHandler);
router.post(
  "/observation-list/:companyId/remove",
  riskController.removeFromObservationHandler,
);
router.post("/detect/:orderId", riskController.runAnomalyDetectionHandler);

module.exports = router;
