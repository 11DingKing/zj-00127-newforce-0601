const CollaborationOrder = require("../models/CollaborationOrder");
const {
  advanceStage,
  submitPrototype,
  reviewPrototype,
  submitDelivery,
  acceptDelivery,
  terminateOrder,
  getOrderTimeline,
  getOrderEvaluationStatus,
} = require("../services/orderService");

const getAllOrders = async (req, res) => {
  try {
    const {
      buyerCompanyId,
      supplierCompanyId,
      capabilityType,
      currentStage,
      status,
      page = 1,
      limit = 20,
    } = req.query;

    const query = {};
    if (buyerCompanyId) query.buyerCompanyId = buyerCompanyId;
    if (supplierCompanyId) query.supplierCompanyId = supplierCompanyId;
    if (capabilityType) query.capabilityType = capabilityType;
    if (currentStage) query.currentStage = currentStage;
    if (status) query.status = status;

    const orders = await CollaborationOrder.find(query)
      .populate("buyerCompanyId", "name shortName contactPerson contactPhone")
      .populate(
        "supplierCompanyId",
        "name shortName contactPerson contactPhone creditScore creditLevel riskStatus",
      )
      .populate("requirementId", "title capabilityNeeded")
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await CollaborationOrder.countDocuments(query);

    res.json({
      orders,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching orders", error: error.message });
  }
};

const getOrderById = async (req, res) => {
  try {
    const order = await CollaborationOrder.findById(req.params.id)
      .populate(
        "buyerCompanyId",
        "name shortName contactPerson contactPhone email creditScore creditLevel riskStatus",
      )
      .populate(
        "supplierCompanyId",
        "name shortName contactPerson contactPhone email creditScore creditLevel riskStatus",
      )
      .populate("requirementId");

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const timeline = await getOrderTimeline(req.params.id);
    const evaluationStatus = await getOrderEvaluationStatus(req.params.id);

    res.json({ order, timeline, evaluationStatus });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching order", error: error.message });
  }
};

const updateOrderStage = async (req, res) => {
  try {
    const { id } = req.params;
    const { targetStage, remarks, operator } = req.body;

    const order = await advanceStage(
      id,
      targetStage,
      remarks,
      operator || "system",
    );
    res.json({ message: `Order advanced to ${targetStage}`, order });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const submitPrototypeHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity, specifications, testReport, operator } = req.body;

    const order = await submitPrototype(
      id,
      { quantity, specifications, testReport },
      operator || "system",
    );

    res.json({
      message: "Prototype submitted successfully",
      prototype: order.prototypeRecords[order.prototypeRecords.length - 1],
      order,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const reviewPrototypeHandler = async (req, res) => {
  try {
    const { id, batchNumber } = req.params;
    const { result, reviewMessage, operator } = req.body;

    const validResults = ["pass", "fail", "retry"];
    if (!validResults.includes(result)) {
      return res.status(400).json({ message: "Invalid result", validResults });
    }

    const order = await reviewPrototype(
      id,
      batchNumber,
      result,
      reviewMessage,
      operator || "system",
    );

    res.json({
      message: `Prototype reviewed: ${result}`,
      prototype: order.prototypeRecords.find(
        (p) => p.batchNumber === batchNumber,
      ),
      order,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const submitDeliveryHandler = async (req, res) => {
  try {
    const { id, batchNumber } = req.params;
    const { actualQuantity, inspectionReport, operator } = req.body;

    const order = await submitDelivery(
      id,
      batchNumber,
      actualQuantity,
      inspectionReport,
      operator || "system",
    );

    res.json({
      message: "Delivery submitted successfully",
      batch: order.deliveryBatches.find((b) => b.batchNumber === batchNumber),
      order,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const acceptDeliveryHandler = async (req, res) => {
  try {
    const { id, batchNumber } = req.params;
    const { acceptanceResult, remarks, operator } = req.body;

    const validResults = ["accepted", "rejected"];
    if (!validResults.includes(acceptanceResult)) {
      return res
        .status(400)
        .json({ message: "Invalid acceptance result", validResults });
    }

    const order = await acceptDelivery(
      id,
      batchNumber,
      acceptanceResult,
      remarks,
      operator || "system",
    );

    res.json({
      message: `Delivery ${acceptanceResult}`,
      batch: order.deliveryBatches.find((b) => b.batchNumber === batchNumber),
      order,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const terminateOrderHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason, operator } = req.body;

    const order = await terminateOrder(id, reason, operator || "system");
    res.json({ message: "Order terminated", order });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const getCompanyOrders = async (req, res) => {
  try {
    const { companyId } = req.params;
    const {
      role = "all",
      currentStage,
      status,
      page = 1,
      limit = 20,
    } = req.query;

    let query = {};
    if (role === "buyer") {
      query.buyerCompanyId = companyId;
    } else if (role === "supplier") {
      query.supplierCompanyId = companyId;
    } else {
      query.$or = [
        { buyerCompanyId: companyId },
        { supplierCompanyId: companyId },
      ];
    }
    if (currentStage) query.currentStage = currentStage;
    if (status) query.status = status;

    const orders = await CollaborationOrder.find(query)
      .populate("buyerCompanyId", "name shortName")
      .populate(
        "supplierCompanyId",
        "name shortName creditScore creditLevel riskStatus",
      )
      .populate("requirementId", "title capabilityNeeded")
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await CollaborationOrder.countDocuments(query);

    const stats = {
      total,
      byStage: {},
      totalAsBuyer: 0,
      totalAsSupplier: 0,
    };

    for (const order of orders) {
      stats.byStage[order.currentStage] =
        (stats.byStage[order.currentStage] || 0) + 1;
      const buyerId =
        order.buyerCompanyId &&
        (order.buyerCompanyId._id || order.buyerCompanyId);
      if (String(buyerId) === String(companyId)) {
        stats.totalAsBuyer++;
      } else {
        stats.totalAsSupplier++;
      }
    }

    res.json({
      orders,
      stats,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching company orders", error: error.message });
  }
};

const getOrderTimelineHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const timeline = await getOrderTimeline(id);
    res.json({ timeline });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getOrderEvaluationStatusHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const status = await getOrderEvaluationStatus(id);
    res.json({ evaluationStatus: status });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getAllOrders,
  getOrderById,
  updateOrderStage,
  submitPrototypeHandler,
  reviewPrototypeHandler,
  submitDeliveryHandler,
  acceptDeliveryHandler,
  terminateOrderHandler,
  getCompanyOrders,
  getOrderTimelineHandler,
  getOrderEvaluationStatusHandler,
};
