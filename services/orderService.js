const CollaborationOrder = require("../models/CollaborationOrder");
const Requirement = require("../models/Requirement");
const { collaborationFacade } = require("./collaboration");
const { ORDER_STAGES } = require("../config/constants");
const CollaborationEvaluation = require("../models/CollaborationEvaluation");

const toStr = (v) => (v == null ? null : String(v));

const generateOrderNumber = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0");
  return `CO-${year}${month}${day}-${random}`;
};

const createOrderFromIntent = async (
  intent,
  requirement,
  operator = "system",
) => {
  return await collaborationFacade.acceptIntentAndCreateOrder(
    intent._id,
    operator,
  );
};

const advanceStage = async (
  orderId,
  targetStage,
  remarks = "",
  operator = "system",
) => {
  return await collaborationFacade.advanceOrderStage(
    orderId,
    targetStage,
    remarks,
    operator,
  );
};

const submitPrototype = async (orderId, prototypeData, operator = "system") => {
  return await collaborationFacade.submitPrototype(
    orderId,
    prototypeData,
    operator,
  );
};

const reviewPrototype = async (
  orderId,
  batchNumber,
  result,
  reviewMessage,
  operator = "system",
) => {
  return await collaborationFacade.reviewPrototype(
    orderId,
    batchNumber,
    result,
    reviewMessage,
    operator,
  );
};

const submitDelivery = async (
  orderId,
  batchNumber,
  actualQuantity,
  inspectionReport,
  operator = "system",
) => {
  return await collaborationFacade.submitDelivery(
    orderId,
    batchNumber,
    actualQuantity,
    inspectionReport,
    operator,
  );
};

const acceptDelivery = async (
  orderId,
  batchNumber,
  acceptanceResult,
  remarks,
  operator = "system",
) => {
  return await collaborationFacade.acceptDelivery(
    orderId,
    batchNumber,
    acceptanceResult,
    remarks,
    operator,
  );
};

const terminateOrder = async (orderId, reason, operator = "system") => {
  return await collaborationFacade.terminateOrder(orderId, reason, operator);
};

const getOrderEvaluationStatus = async (orderId) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  const buyerEval = await CollaborationEvaluation.findOne({
    orderId: oid,
    evaluatorCompanyId: order.buyerCompanyId,
  });
  const supplierEval = await CollaborationEvaluation.findOne({
    orderId: oid,
    evaluatorCompanyId: order.supplierCompanyId,
  });

  return {
    orderId: oid,
    orderCompleted: order.currentStage === "completed",
    buyerEvaluated: !!buyerEval,
    supplierEvaluated: !!supplierEval,
    allEvaluated: !!buyerEval && !!supplierEval,
    buyerEvaluationId: buyerEval ? toStr(buyerEval._id) : null,
    supplierEvaluationId: supplierEval ? toStr(supplierEval._id) : null,
    canBuyerEvaluate: order.currentStage === "completed" && !buyerEval,
    canSupplierEvaluate: order.currentStage === "completed" && !supplierEval,
  };
};

const getOrderTimeline = async (orderId) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  const timeline = [];

  timeline.push({
    type: "order_created",
    timestamp: order.createdAt,
    title: "订单创建",
    description: `订单 ${order.orderNumber} 已创建`,
  });

  (order.stageHistory || []).forEach((stage) => {
    timeline.push({
      type: "stage_change",
      timestamp: stage.enteredAt,
      title: `进入${stage.stage}阶段`,
      description: stage.remarks || "",
      operator: stage.operator,
    });
  });

  (order.prototypeRecords || []).forEach((prototype) => {
    timeline.push({
      type: "prototype",
      timestamp: prototype.submittedAt,
      title: `打样提交 ${prototype.batchNumber}`,
      description: `数量: ${prototype.quantity}, 结果: ${prototype.result}`,
      result: prototype.result,
    });
  });

  (order.deliveryBatches || []).forEach((batch) => {
    if (batch.actualDeliveryDate) {
      timeline.push({
        type: "delivery",
        timestamp: batch.actualDeliveryDate,
        title: `交付批次 ${batch.batchNumber}`,
        description: `计划: ${batch.plannedQuantity}, 实际: ${batch.actualQuantity}, 状态: ${batch.status}`,
      });
    }
  });

  timeline.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  return timeline;
};

module.exports = {
  createOrderFromIntent,
  generateOrderNumber,
  advanceStage,
  submitPrototype,
  reviewPrototype,
  submitDelivery,
  acceptDelivery,
  terminateOrder,
  getOrderTimeline,
  getOrderEvaluationStatus,
};
