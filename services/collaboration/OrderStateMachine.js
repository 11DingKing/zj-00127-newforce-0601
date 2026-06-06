const CollaborationOrder = require("../../models/CollaborationOrder");
const Company = require("../../models/Company");
const Requirement = require("../../models/Requirement");
const capacityLedger = require("./CapacityLedger");
const { ORDER_STAGES } = require("../../config/constants");
const { detectAndRecordAnomalies } = require("../riskService");

const toStr = (v) => (v == null ? null : String(v));

const TERMINAL_STAGES = ["completed", "terminated"];

const VALID_TRANSITIONS = {
  negotiation: ["prototyping", "terminated"],
  prototyping: ["mass_production", "terminated"],
  mass_production: ["delivery", "terminated"],
  delivery: ["completed", "terminated"],
  completed: [],
  terminated: [],
};

class OrderStateMachine {
  constructor() {
    this._stageHandlers = new Map();
    this._registerDefaultHandlers();
  }

  _registerDefaultHandlers() {
    this._stageHandlers.set(
      "onEnterCompleted",
      this._onEnterCompleted.bind(this),
    );
    this._stageHandlers.set(
      "onEnterTerminated",
      this._onEnterTerminated.bind(this),
    );
    this._stageHandlers.set("onStageChange", this._onStageChange.bind(this));
  }

  async _onStageChange(order, fromStage, toStage, operator) {
    await capacityLedger.transfer(
      order._id,
      order.supplierCompanyId,
      order.capabilityType,
      fromStage,
      toStage,
      order.totalQuantity,
    );
    await capacityLedger.refresh(order.supplierCompanyId, order.capabilityType);
  }

  async _onEnterCompleted(order, operator) {
    order.status = "completed";
    order.completedAt = new Date().toISOString();
    order.evaluationStatus = {
      buyerEvaluated: false,
      supplierEvaluated: false,
    };
    await this._updateCompanyOrderStats(order.supplierCompanyId, false, true);
  }

  async _onEnterTerminated(order, reason, operator) {
    order.status = "terminated";
    order.terminatedAt = new Date().toISOString();
    order.terminationReason = reason;
    await detectAndRecordAnomalies(toStr(order._id), {
      event: "order_terminated",
      reason,
    });
  }

  async _updateCompanyOrderStats(
    companyId,
    isSupplier = true,
    increment = true,
  ) {
    const cid = toStr(companyId);
    const updateField = isSupplier
      ? "totalOrdersReceived"
      : "totalOrdersCompleted";
    const updateValue = increment ? 1 : -1;
    await Company.findByIdAndUpdate(
      cid,
      { $inc: { [updateField]: updateValue } },
      { new: true },
    );
  }

  _validateTransition(fromStage, targetStage) {
    if (TERMINAL_STAGES.includes(fromStage)) {
      throw new Error(`Order is already ${fromStage}, cannot advance stage`);
    }

    const targetIndex = ORDER_STAGES.indexOf(targetStage);
    if (targetIndex === -1) {
      throw new Error("Invalid target stage");
    }

    const isTerminalTarget = TERMINAL_STAGES.includes(targetStage);
    if (!isTerminalTarget) {
      const currentIndex = ORDER_STAGES.indexOf(fromStage);
      if (targetIndex <= currentIndex) {
        throw new Error("Can only advance to a later stage");
      }
      const allowed = VALID_TRANSITIONS[fromStage] || [];
      if (!allowed.includes(targetStage)) {
        throw new Error(
          `Cannot transition from ${fromStage} to ${targetStage} directly`,
        );
      }
    }

    return true;
  }

  async advanceStage(orderId, targetStage, remarks = "", operator = "system") {
    const oid = toStr(orderId);
    const order = await CollaborationOrder.findById(oid);
    if (!order) {
      throw new Error("Order not found");
    }

    this._validateTransition(order.currentStage, targetStage);

    if (order.status !== "active" && !TERMINAL_STAGES.includes(targetStage)) {
      throw new Error("Order is not active");
    }

    const fromStage = order.currentStage;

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

    const onStageChange = this._stageHandlers.get("onStageChange");
    if (onStageChange) {
      await onStageChange(order, fromStage, targetStage, operator);
    }

    const handlerKey = `onEnter${targetStage
      .split("_")
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join("")}`;
    const handler = this._stageHandlers.get(handlerKey);
    if (handler) {
      await handler(order, remarks, operator);
    }

    await order.save();
    return order;
  }

  async submitPrototype(orderId, prototypeData, operator = "system") {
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

    const batchNumber = `PROT-${String(
      (order.prototypeRecords || []).length + 1,
    ).padStart(3, "0")}`;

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
  }

  async reviewPrototype(
    orderId,
    batchNumber,
    result,
    reviewMessage,
    operator = "system",
  ) {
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
      const updated = await this.advanceStage(
        oid,
        "mass_production",
        "Prototype passed, moving to mass production",
        operator,
      );
      return updated;
    }

    if (result === "fail") {
      order.prototypeRetries = (order.prototypeRetries || 0) + 1;
      if (order.prototypeRetries >= (order.maxPrototypeRetries || 3)) {
        await detectAndRecordAnomalies(oid, {
          event: "prototype_fail",
          batchNumber,
        });
        const updated = await this.advanceStage(
          oid,
          "terminated",
          `Prototype failed after ${order.maxPrototypeRetries || 3} attempts`,
          operator,
        );
        return updated;
      }
      await detectAndRecordAnomalies(oid, {
        event: "prototype_fail",
        batchNumber,
      });
    } else if (result === "retry") {
      order.prototypeRetries = (order.prototypeRetries || 0) + 1;
    }

    await order.save();
    return order;
  }

  async submitDelivery(
    orderId,
    batchNumber,
    actualQuantity,
    inspectionReport,
    operator = "system",
  ) {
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
      const updated = await this.advanceStage(
        oid,
        "delivery",
        "First delivery submitted",
        operator,
      );
      return updated;
    }

    await order.save();
    return order;
  }

  async acceptDelivery(
    orderId,
    batchNumber,
    acceptanceResult,
    remarks,
    operator = "system",
  ) {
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
      const updated = await this.advanceStage(
        oid,
        "completed",
        "All deliveries accepted, order completed",
        operator,
      );
      return updated;
    }

    await order.save();
    return order;
  }

  async terminateOrder(orderId, reason, operator = "system") {
    return await this.advanceStage(orderId, "terminated", reason, operator);
  }

  registerHandler(stage, handler) {
    this._stageHandlers.set(stage, handler);
  }
}

const orderStateMachine = new OrderStateMachine();

module.exports = orderStateMachine;
module.exports.OrderStateMachine = OrderStateMachine;
module.exports.VALID_TRANSITIONS = VALID_TRANSITIONS;
