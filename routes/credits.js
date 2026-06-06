const express = require("express");
const router = express.Router();
const creditController = require("../controllers/creditController");

router.post("/evaluations", creditController.createEvaluationHandler);
router.get("/company/:companyId", creditController.getCompanyCreditHandler);
router.get(
  "/company/:companyId/evaluations",
  creditController.getCompanyEvaluationsHandler,
);
router.get(
  "/order/:orderId/evaluations",
  creditController.getOrderEvaluationsHandler,
);
router.get(
  "/company/:companyId/can-accept",
  creditController.checkCanAcceptNewOrdersHandler,
);
router.post(
  "/company/:companyId/adjust",
  creditController.adjustCreditScoreHandler,
);

module.exports = router;
