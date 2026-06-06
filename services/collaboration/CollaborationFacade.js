const Requirement = require("../../models/Requirement");
const CollaborationIntent = require("../../models/CollaborationIntent");
const CollaborationOrder = require("../../models/CollaborationOrder");
const Company = require("../../models/Company");
const matchingEngine = require("./MatchingEngine");
const capacityLedger = require("./CapacityLedger");
const orderStateMachine = require("./OrderStateMachine");
const { checkCanAcceptNewOrders } = require("../creditService");
const { ORDER_STAGES } = require("../../config/constants");

const toStr = (v) => (v == null ? null : String(v));

class CollaborationFacade {
  constructor() {
    this.matching = matchingEngine;
    this.capacity = capacityLedger;
    this.orderFlow = orderStateMachine;
  }

  configureMatchingWeights(weights) {
    this.matching.setWeights(weights);
  }

  getMatchingWeights() {
    return this.matching.getWeights();
  }

  async matchCompaniesForRequirement(requirementId, limit = 5) {
    return await this.matching.findMatchingCompanies(requirementId, limit);
  }

  async matchRequirementsForCompany(companyId, limit = 10) {
    return await this.matching.findMatchingRequirements(companyId, limit);
  }

  async getMatchRecommendations(requirementId) {
    return await this.matching.getMatchRecommendations(requirementId);
  }

  calculateMatchScore(company, requirement) {
    return this.matching.calculateMatchScore(company, requirement);
  }

  getMatchScoreBreakdown(company, requirement) {
    return this.matching.getScoreBreakdown(company, requirement);
  }

  async getCompanyCapacity(companyId, capabilityType) {
    return await this.capacity.getCapacity(companyId, capabilityType);
  }

  async checkCanAcceptOrder(companyId, capabilityType, quantity) {
    return await this.capacity.canAccept(companyId, capabilityType, quantity);
  }

  async getCapacityWarnings() {
    return await this.capacity.getWarnings();
  }

  async refreshCapacity(companyId, capabilityType) {
    return await this.capacity.refresh(companyId, capabilityType);
  }

  async createCollaborationIntent(intentData) {
    const {
      requirementId,
      fromCompanyId,
      toCompanyId,
      message,
      proposedQuantity,
      proposedUnit,
      proposedDeliveryCycle,
      proposedPrice,
      capabilityType,
    } = intentData;

    const [requirement, fromCompany, toCompany] = await Promise.all([
      Requirement.findById(requirementId),
      Company.findById(fromCompanyId),
      Company.findById(toCompanyId),
    ]);

    if (!requirement) throw new Error("Requirement not found");
    if (!fromCompany) throw new Error("From company not found");
    if (!toCompany) throw new Error("To company not found");

    if (requirement.status !== "open") {
      throw new Error("Requirement is not open for collaboration");
    }

    const resolvedCapability = capabilityType || requirement.capabilityNeeded;

    const creditCheck = await checkCanAcceptNewOrders(toCompanyId);
    if (!creditCheck.canAccept) {
      throw new Error(`供应商无法承接新订单：${creditCheck.reason}`);
    }

    const capacityCheck = await this.capacity.canAccept(
      toCompanyId,
      resolvedCapability,
      proposedQuantity,
    );
    if (!capacityCheck.canAccept) {
      throw new Error(
        `Cannot create intent: supplier capacity insufficient - ${capacityCheck.reason}`,
      );
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const matchedScore = this.calculateMatchScore(toCompany, requirement);

    const intent = new CollaborationIntent({
      requirementId,
      fromCompanyId,
      toCompanyId,
      message,
      proposedQuantity,
      proposedUnit,
      proposedDeliveryCycle,
      proposedPrice,
      capabilityType: resolvedCapability,
      expiresAt,
      matchedScore,
    });

    await intent.save();
    return intent;
  }

  _generateOrderNumber() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const random = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, "0");
    return `CO-${year}${month}${day}-${random}`;
  }

  _generateDeliveryBatches(totalQuantity, deliveryCycle, unit) {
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
  }

  async acceptIntentAndCreateOrder(intentId, operator = "system") {
    const intent = await CollaborationIntent.findById(intentId);
    if (!intent) {
      throw new Error("Intent not found");
    }
    if (intent.status !== "pending") {
      throw new Error("Intent has already been responded to");
    }

    const requirement = await Requirement.findById(intent.requirementId);
    if (!requirement) {
      throw new Error("Requirement not found");
    }

    const creditCheck = await checkCanAcceptNewOrders(intent.toCompanyId);
    if (!creditCheck.canAccept) {
      throw new Error(`供应商无法承接新订单：${creditCheck.reason}`);
    }

    const capacityCheck = await this.capacity.canAccept(
      intent.toCompanyId,
      intent.capabilityType,
      intent.proposedQuantity,
    );
    if (!capacityCheck.canAccept) {
      throw new Error(`Cannot create order: ${capacityCheck.reason}`);
    }

    const orderNumber = this._generateOrderNumber();
    const deliveryBatches = this._generateDeliveryBatches(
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

    await this._updateCompanyOrderStats(intent.toCompanyId, true, true);

    await this.capacity.occupy(
      order._id,
      order.supplierCompanyId,
      order.capabilityType,
      order.totalQuantity,
    );

    return order;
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

  async advanceOrderStage(
    orderId,
    targetStage,
    remarks = "",
    operator = "system",
  ) {
    return await this.orderFlow.advanceStage(
      orderId,
      targetStage,
      remarks,
      operator,
    );
  }

  async submitPrototype(orderId, prototypeData, operator = "system") {
    return await this.orderFlow.submitPrototype(
      orderId,
      prototypeData,
      operator,
    );
  }

  async reviewPrototype(
    orderId,
    batchNumber,
    result,
    reviewMessage,
    operator = "system",
  ) {
    return await this.orderFlow.reviewPrototype(
      orderId,
      batchNumber,
      result,
      reviewMessage,
      operator,
    );
  }

  async submitDelivery(
    orderId,
    batchNumber,
    actualQuantity,
    inspectionReport,
    operator = "system",
  ) {
    return await this.orderFlow.submitDelivery(
      orderId,
      batchNumber,
      actualQuantity,
      inspectionReport,
      operator,
    );
  }

  async acceptDelivery(
    orderId,
    batchNumber,
    acceptanceResult,
    remarks,
    operator = "system",
  ) {
    return await this.orderFlow.acceptDelivery(
      orderId,
      batchNumber,
      acceptanceResult,
      remarks,
      operator,
    );
  }

  async terminateOrder(orderId, reason, operator = "system") {
    return await this.orderFlow.terminateOrder(orderId, reason, operator);
  }

  getValidStageTransitions() {
    const transitions = {};
    ORDER_STAGES.forEach((stage) => {
      transitions[stage] = this._getValidNextStages(stage);
    });
    return transitions;
  }

  _getValidNextStages(currentStage) {
    const { VALID_TRANSITIONS } = require("./OrderStateMachine");
    return VALID_TRANSITIONS[currentStage] || [];
  }
}

const collaborationFacade = new CollaborationFacade();

module.exports = collaborationFacade;
module.exports.CollaborationFacade = CollaborationFacade;
