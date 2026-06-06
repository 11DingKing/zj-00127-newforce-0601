const CollaborationOrder = require("../models/CollaborationOrder");
const Requirement = require("../models/Requirement");
const {
  checkCapacityBeforeOrder,
  updateCompanyOrderStats,
} = require("./capacityService");
const { ORDER_STAGES } = require("../config/constants");
const { detectAndRecordAnomalies } = require("./riskService");
const { checkCanAcceptNewOrders } = require("./creditService");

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
  const creditCheck = await checkCanAcceptNewOrders(intent.toCompanyId);
  if (!creditCheck.canAccept) {
    throw new Error(`供应商无法承接新订单：${creditCheck.reason}`);
  }

  const capacityCheck = await checkCapacityBeforeOrder(
    intent.toCompanyId,
    intent.capabilityType,
    intent.proposedQuantity,
  );

  if (!capacityCheck.canAccept) {
    throw new Error(`Cannot create order: ${capacityCheck.reason}`);
  }

  const orderNumber = generateOrderNumber();

  const deliveryBatches = generateDeliveryBatches(
    intent.proposedQuantity,
    intent.proposedDeliveryCycle,
    intent.proposedUnit,
  );

  const order = new CollaborationOrder({
    orderNumber,
    requirementId: toStr(requirement._id),
    intentId: toStr(intent._id),
    buyerCompanyId: toStr(intent.fromCompanyId),
    supplierCompanyId: toStr(intent.toCompanyId),
    title: requirement.title,
    description: requirement.description,
    capabilityType: intent.capabilityType,
    totalQuantity: intent.proposedQuantity,
    unit: intent.proposedUnit,
    totalPrice: intent.proposedPrice,
    deliveryCycle: intent.proposedDeliveryCycle,
    deliveryBatches,
    specifications: requirement.specifications,
    currentStage: "negotiation",
    evaluationStatus: {
      buyerEvaluated: false,
      supplierEvaluated: false,
    },
    stageHistory: [
      {
        stage: "negotiation",
        operator,
      },
    ],
  });

  await order.save();

  await Requirement.findByIdAndUpdate(toStr(requirement._id), {
    status: "matched",
    $push: { matchedOrders: toStr(order._id) },
  });

  await updateCompanyOrderStats(intent.toCompanyId, true, true);

  return order;
};

const generateDeliveryBatches = (totalQuantity, deliveryCycle, unit) => {
  const batches = [];
  const batchCount = Math.max(1, Math.ceil(deliveryCycle / 7));
  const batchQuantity = Math.ceil(totalQuantity / batchCount);

  let remainingQuantity = totalQuantity;
  const startDate = new Date();

  for (let i = 0; i < batchCount; i++) {
    const plannedQty = Math.min(batchQuantity, remainingQuantity);
    batches.push({
      batchNumber: `BATCH-${String(i + 1).padStart(3, "0")}`,
      plannedQuantity: plannedQty,
      actualQuantity: 0,
      plannedDeliveryDate: new Date(
        startDate.getTime() + (i + 1) * 7 * 24 * 60 * 60 * 1000,
      ).toISOString(),
      status: "pending",
    });
    remainingQuantity -= plannedQty;
  }

  return batches;
};

const TERMINAL_STAGES = ["completed", "terminated"];

const advanceStage = async (
  orderId,
  targetStage,
  remarks = "",
  operator = "system",
) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  if (TERMINAL_STAGES.includes(order.currentStage)) {
    throw new Error(
      `Order is already ${order.currentStage}, cannot advance stage`,
    );
  }

  const currentIndex = ORDER_STAGES.indexOf(order.currentStage);
  const targetIndex = ORDER_STAGES.indexOf(targetStage);

  if (targetIndex === -1) {
    throw new Error("Invalid target stage");
  }

  if (
    TERMINAL_STAGES.includes(targetStage) === false &&
    targetIndex <= currentIndex
  ) {
    throw new Error("Can only advance to a later stage");
  }

  if (order.status !== "active" && !TERMINAL_STAGES.includes(targetStage)) {
    throw new Error("Order is not active");
  }

  const currentHistory = (order.stageHistory || []).find(
    (h) => h.stage === order.currentStage && !h.exitedAt,
  );
  if (currentHistory) {
    currentHistory.exitedAt = new Date().toISOString();
  }

  (order.stageHistory ||= []).push({
    stage: targetStage,
    enteredAt: new Date().toISOString(),
    remarks,
    operator,
  });

  order.currentStage = targetStage;

  if (targetStage === "completed") {
    order.status = "completed";
    order.completedAt = new Date().toISOString();
    order.evaluationStatus = {
      buyerEvaluated: false,
      supplierEvaluated: false,
    };
    await updateCompanyOrderStats(order.supplierCompanyId, false, true);
  } else if (targetStage === "terminated") {
    order.status = "terminated";
    order.terminatedAt = new Date().toISOString();
    order.terminationReason = remarks;
    await detectAndRecordAnomalies(oid, {
      event: "order_terminated",
      reason: remarks,
    });
  }

  await order.save();
  return order;
};

const submitPrototype = async (orderId, prototypeData, operator = "system") => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  if (TERMINAL_STAGES.includes(order.currentStage)) {
    throw new Error(
      `Order is already ${order.currentStage}, cannot submit prototype`,
    );
  }

  if (order.currentStage !== "prototyping") {
    throw new Error("Order is not in prototyping stage");
  }

  const batchNumber = `PROT-${String((order.prototypeRecords || []).length + 1).padStart(3, "0")}`;

  (order.prototypeRecords ||= []).push({
    batchNumber,
    quantity: prototypeData.quantity,
    specifications: prototypeData.specifications || order.specifications,
    testReport: prototypeData.testReport || "",
    result: "pending",
    submittedAt: new Date().toISOString(),
  });

  await order.save();
  return order;
};

const reviewPrototype = async (
  orderId,
  batchNumber,
  result,
  reviewMessage,
  operator = "system",
) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  if (TERMINAL_STAGES.includes(order.currentStage)) {
    throw new Error(
      `Order is already ${order.currentStage}, cannot review prototype`,
    );
  }

  if (order.currentStage !== "prototyping") {
    throw new Error("Order is not in prototyping stage");
  }

  const prototype = (order.prototypeRecords || []).find(
    (p) => p.batchNumber === batchNumber,
  );
  if (!prototype) {
    throw new Error("Prototype batch not found");
  }

  prototype.result = result;
  prototype.reviewMessage = reviewMessage;
  prototype.reviewedAt = new Date().toISOString();
  prototype.reviewedBy = operator;

  if (result === "pass") {
    await advanceStage(
      oid,
      "mass_production",
      "Prototype passed, moving to mass production",
      operator,
    );
    const updated = await CollaborationOrder.findById(oid);
    return updated;
  } else if (result === "fail") {
    order.prototypeRetries = (order.prototypeRetries || 0) + 1;
    if (order.prototypeRetries >= (order.maxPrototypeRetries || 3)) {
      await detectAndRecordAnomalies(oid, {
        event: "prototype_fail",
        batchNumber,
      });
      await advanceStage(
        oid,
        "terminated",
        `Prototype failed after ${order.maxPrototypeRetries || 3} attempts`,
        operator,
      );
      const updated = await CollaborationOrder.findById(oid);
      return updated;
    } else {
      await detectAndRecordAnomalies(oid, {
        event: "prototype_fail",
        batchNumber,
      });
    }
  } else if (result === "retry") {
    order.prototypeRetries = (order.prototypeRetries || 0) + 1;
  }

  await order.save();
  return order;
};

const submitDelivery = async (
  orderId,
  batchNumber,
  actualQuantity,
  inspectionReport,
  operator = "system",
) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  if (TERMINAL_STAGES.includes(order.currentStage)) {
    throw new Error(
      `Order is already ${order.currentStage}, cannot submit delivery`,
    );
  }

  if (!["mass_production", "delivery"].includes(order.currentStage)) {
    throw new Error("Order is not in delivery stage");
  }

  const batch = (order.deliveryBatches || []).find(
    (b) => b.batchNumber === batchNumber,
  );
  if (!batch) {
    throw new Error("Delivery batch not found");
  }

  batch.actualQuantity = actualQuantity;
  batch.actualDeliveryDate = new Date().toISOString();
  batch.status = "delivered";
  batch.inspectionReport = inspectionReport || "";

  if (
    batch.plannedDeliveryDate &&
    new Date(batch.actualDeliveryDate) > new Date(batch.plannedDeliveryDate)
  ) {
    await detectAndRecordAnomalies(oid, {
      event: "delivery_overdue",
      batchNumber,
    });
  }

  order.totalDelivered = (order.totalDelivered || 0) + actualQuantity;

  if (order.currentStage === "mass_production") {
    await advanceStage(oid, "delivery", "First delivery submitted", operator);
    const updated = await CollaborationOrder.findById(oid);
    return updated;
  }

  await order.save();
  return order;
};

const acceptDelivery = async (
  orderId,
  batchNumber,
  acceptanceResult,
  remarks,
  operator = "system",
) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  if (TERMINAL_STAGES.includes(order.currentStage)) {
    throw new Error(
      `Order is already ${order.currentStage}, cannot accept delivery`,
    );
  }

  if (order.currentStage !== "delivery") {
    throw new Error("Order is not in delivery stage");
  }

  const batch = (order.deliveryBatches || []).find(
    (b) => b.batchNumber === batchNumber,
  );
  if (!batch) {
    throw new Error("Delivery batch not found");
  }

  batch.status = acceptanceResult === "accepted" ? "accepted" : "rejected";
  batch.acceptanceResult = acceptanceResult;
  batch.acceptedAt = new Date().toISOString();
  batch.remarks = remarks || "";

  if (acceptanceResult === "accepted") {
    order.totalAccepted = (order.totalAccepted || 0) + batch.actualQuantity;
  } else {
    await detectAndRecordAnomalies(oid, {
      event: "delivery_rejected",
      batchNumber,
    });
  }

  const allBatchesProcessed = (order.deliveryBatches || []).every(
    (b) => b.status === "accepted" || b.status === "rejected",
  );

  if (
    allBatchesProcessed &&
    order.totalAccepted >= (order.totalQuantity || 0) * 0.95
  ) {
    await advanceStage(
      oid,
      "completed",
      "All deliveries accepted, order completed",
      operator,
    );
    const updated = await CollaborationOrder.findById(oid);
    return updated;
  }

  await order.save();
  return order;
};

const terminateOrder = async (orderId, reason, operator = "system") => {
  return await advanceStage(orderId, "terminated", reason, operator);
};

const getOrderEvaluationStatus = async (orderId) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  const CollaborationEvaluation = require("../models/CollaborationEvaluation");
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
