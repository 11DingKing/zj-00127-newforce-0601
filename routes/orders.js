const express = require("express");
const router = express.Router();
const orderController = require("../controllers/orderController");

router.get("/", orderController.getAllOrders);
router.get("/:id", orderController.getOrderById);
router.get("/:id/timeline", orderController.getOrderTimelineHandler);
router.get(
  "/:id/evaluation-status",
  orderController.getOrderEvaluationStatusHandler,
);
router.post("/:id/stage", orderController.updateOrderStage);
router.post("/:id/prototype", orderController.submitPrototypeHandler);
router.post(
  "/:id/prototype/:batchNumber/review",
  orderController.reviewPrototypeHandler,
);
router.post(
  "/:id/delivery/:batchNumber",
  orderController.submitDeliveryHandler,
);
router.post(
  "/:id/delivery/:batchNumber/accept",
  orderController.acceptDeliveryHandler,
);
router.post("/:id/terminate", orderController.terminateOrderHandler);

module.exports = router;
