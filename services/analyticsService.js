const CollaborationOrder = require("../models/CollaborationOrder");
const Requirement = require("../models/Requirement");
const Company = require("../models/Company");
const { CAPABILITY_NAMES, STAGE_NAMES } = require("../config/constants");

const toStr = (v) => (v == null ? null : String(v));

const getOverviewStats = async () => {
  const [totalCompanies, totalRequirements, totalOrders] = await Promise.all([
    Company.countDocuments({ status: "active" }),
    Requirement.countDocuments(),
    CollaborationOrder.countDocuments(),
  ]);

  const completedOrders = await CollaborationOrder.countDocuments({
    currentStage: "completed",
  });
  const terminatedOrders = await CollaborationOrder.countDocuments({
    currentStage: "terminated",
  });
  const activeOrders = totalOrders - completedOrders - terminatedOrders;

  const successRate =
    totalOrders > 0 ? ((completedOrders / totalOrders) * 100).toFixed(2) : 0;

  return {
    totalCompanies,
    totalRequirements,
    totalOrders,
    activeOrders,
    completedOrders,
    terminatedOrders,
    successRate: Number(successRate),
  };
};

const getCapabilityHeatmap = async () => {
  const requirements = await Requirement.aggregate([
    { $group: { _id: "$capabilityNeeded", count: { $sum: 1 } } },
  ]);

  const orders = await CollaborationOrder.aggregate([
    {
      $group: {
        _id: "$capabilityType",
        count: { $sum: 1 },
        totalQuantity: { $sum: "$totalQuantity" },
      },
    },
  ]);

  const companies = await Company.aggregate([
    { $unwind: "$capabilities" },
    {
      $group: {
        _id: "$capabilities.type",
        count: { $sum: 1 },
        totalCapacity: { $sum: "$capabilities.capacity" },
      },
    },
  ]);

  const heatmap = {};

  Object.keys(CAPABILITY_NAMES).forEach((cap) => {
    const req = requirements.find((r) => r._id === cap);
    const ord = orders.find((o) => o._id === cap);
    const comp = companies.find((c) => c._id === cap);

    heatmap[cap] = {
      name: CAPABILITY_NAMES[cap],
      supplyCount: comp ? comp.count : 0,
      supplyCapacity: comp ? comp.totalCapacity : 0,
      demandCount: req ? req.count : 0,
      matchCount: ord ? ord.count : 0,
      totalTransactionVolume: ord ? ord.totalQuantity : 0,
      matchRate:
        req && req.count > 0
          ? (((ord ? ord.count : 0) / req.count) * 100).toFixed(2)
          : 0,
    };
  });

  return heatmap;
};

const getCollaborationNetwork = async () => {
  const orders = await CollaborationOrder.find({
    currentStage: { $nin: ["terminated"] },
  })
    .populate("buyerCompanyId", "name shortName capabilities")
    .populate("supplierCompanyId", "name shortName capabilities");

  const nodeMap = new Map();
  const links = [];

  orders.forEach((order) => {
    const buyerId = toStr(
      order.buyerCompanyId &&
        (order.buyerCompanyId._id || order.buyerCompanyId),
    );
    const supplierId = toStr(
      order.supplierCompanyId &&
        (order.supplierCompanyId._id || order.supplierCompanyId),
    );
    const buyerName =
      order.buyerCompanyId && order.buyerCompanyId.name
        ? order.buyerCompanyId.name
        : "Unknown";
    const buyerShortName =
      order.buyerCompanyId && order.buyerCompanyId.shortName
        ? order.buyerCompanyId.shortName
        : "Unknown";
    const buyerCaps =
      order.buyerCompanyId && order.buyerCompanyId.capabilities
        ? order.buyerCompanyId.capabilities
        : [];
    const supplierName =
      order.supplierCompanyId && order.supplierCompanyId.name
        ? order.supplierCompanyId.name
        : "Unknown";
    const supplierShortName =
      order.supplierCompanyId && order.supplierCompanyId.shortName
        ? order.supplierCompanyId.shortName
        : "Unknown";
    const supplierCaps =
      order.supplierCompanyId && order.supplierCompanyId.capabilities
        ? order.supplierCompanyId.capabilities
        : [];

    if (!nodeMap.has(buyerId)) {
      nodeMap.set(buyerId, {
        id: buyerId,
        name: buyerName,
        shortName: buyerShortName,
        value: 0,
        capabilities: buyerCaps,
      });
    }
    if (!nodeMap.has(supplierId)) {
      nodeMap.set(supplierId, {
        id: supplierId,
        name: supplierName,
        shortName: supplierShortName,
        value: 0,
        capabilities: supplierCaps,
      });
    }

    const buyerNode = nodeMap.get(buyerId);
    const supplierNode = nodeMap.get(supplierId);
    buyerNode.value += 1;
    supplierNode.value += 1;

    const existingLink = links.find(
      (l) =>
        (l.source === buyerId && l.target === supplierId) ||
        (l.source === supplierId && l.target === buyerId),
    );

    if (existingLink) {
      existingLink.value += 1;
    } else {
      links.push({
        source: buyerId,
        target: supplierId,
        value: 1,
        capabilityType: order.capabilityType,
        orderCount: 1,
      });
    }
  });

  const nodes = Array.from(nodeMap.values());
  nodes.sort((a, b) => b.value - a.value);

  const topConnections = [];
  links.sort((a, b) => b.value - a.value);
  links.slice(0, 10).forEach((link) => {
    const source = nodeMap.get(link.source);
    const target = nodeMap.get(link.target);
    topConnections.push({
      sourceName: source ? source.name : "Unknown",
      targetName: target ? target.name : "Unknown",
      collaborationCount: link.value,
      capabilityType: link.capabilityType,
    });
  });

  return {
    nodes,
    links,
    topConnections,
    mostActiveCompanies: nodes.slice(0, 10),
  };
};

const getStageDistribution = async () => {
  const distribution = await CollaborationOrder.aggregate([
    { $group: { _id: "$currentStage", count: { $sum: 1 } } },
  ]);

  const result = {};
  Object.keys(STAGE_NAMES).forEach((stage) => {
    const item = distribution.find((d) => d._id === stage);
    result[stage] = {
      name: STAGE_NAMES[stage],
      count: item ? item.count : 0,
    };
  });

  return result;
};

const getMonthlyTrend = async (months = 6) => {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - months);

  const orders = await CollaborationOrder.aggregate([
    {
      $match: {
        createdAt: {
          $gte: startDate.toISOString(),
          $lte: endDate.toISOString(),
        },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        total: { $sum: 1 },
        completed: {
          $sum: { $cond: [{ $eq: ["$currentStage", "completed"] }, 1, 0] },
        },
        totalValue: { $sum: "$totalPrice" },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
  ]);

  const requirements = await Requirement.aggregate([
    {
      $match: {
        createdAt: {
          $gte: startDate.toISOString(),
          $lte: endDate.toISOString(),
        },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
  ]);

  const trend = [];
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date();
    date.setMonth(date.getMonth() - i);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    const orderStat = orders.find(
      (o) => o._id.year === year && o._id.month === month,
    );
    const reqStat = requirements.find(
      (r) => r._id.year === year && r._id.month === month,
    );

    trend.push({
      month: `${year}-${String(month).padStart(2, "0")}`,
      newRequirements: reqStat ? reqStat.count : 0,
      newOrders: orderStat ? orderStat.total : 0,
      completedOrders: orderStat ? orderStat.completed : 0,
      totalValue: orderStat ? orderStat.totalValue : 0,
    });
  }

  return trend;
};

const getCompanyPerformance = async (companyId) => {
  const cid = toStr(companyId);
  const allOrders = await CollaborationOrder.find({});
  const ordersAsSupplier = allOrders.filter(
    (o) => toStr(o.supplierCompanyId) === cid,
  );
  const ordersAsBuyer = allOrders.filter(
    (o) => toStr(o.buyerCompanyId) === cid,
  );

  const totalAsSupplier = ordersAsSupplier.length;
  const completedAsSupplier = ordersAsSupplier.filter(
    (o) => o.currentStage === "completed",
  ).length;
  const totalAsBuyer = ordersAsBuyer.length;
  const completedAsBuyer = ordersAsBuyer.filter(
    (o) => o.currentStage === "completed",
  ).length;

  const onTimeDeliveries = ordersAsSupplier.filter((order) => {
    if (order.currentStage !== "completed") return false;
    return (order.deliveryBatches || []).every((batch) => {
      if (!batch.actualDeliveryDate || !batch.plannedDeliveryDate) return true;
      return (
        new Date(batch.actualDeliveryDate) <=
        new Date(batch.plannedDeliveryDate)
      );
    });
  }).length;

  const partners = new Set();
  ordersAsSupplier.forEach((o) => {
    if (o.buyerCompanyId)
      partners.add(
        toStr((o.buyerCompanyId && o.buyerCompanyId._id) || o.buyerCompanyId),
      );
  });
  ordersAsBuyer.forEach((o) => {
    if (o.supplierCompanyId)
      partners.add(
        toStr(
          (o.supplierCompanyId && o.supplierCompanyId._id) ||
            o.supplierCompanyId,
        ),
      );
  });

  return {
    totalAsSupplier,
    completedAsSupplier,
    supplierSuccessRate:
      totalAsSupplier > 0
        ? ((completedAsSupplier / totalAsSupplier) * 100).toFixed(2)
        : 0,
    totalAsBuyer,
    completedAsBuyer,
    buyerSuccessRate:
      totalAsBuyer > 0
        ? ((completedAsBuyer / totalAsBuyer) * 100).toFixed(2)
        : 0,
    onTimeDeliveryRate:
      completedAsSupplier > 0
        ? ((onTimeDeliveries / completedAsSupplier) * 100).toFixed(2)
        : 0,
    collaborationPartners: partners.size,
  };
};

const getFullAnalytics = async () => {
  const [overview, heatmap, network, stageDistribution, monthlyTrend] =
    await Promise.all([
      getOverviewStats(),
      getCapabilityHeatmap(),
      getCollaborationNetwork(),
      getStageDistribution(),
      getMonthlyTrend(),
    ]);

  return {
    overview,
    capabilityHeatmap: heatmap,
    collaborationNetwork: network,
    stageDistribution,
    monthlyTrend,
    generatedAt: new Date(),
  };
};

module.exports = {
  getOverviewStats,
  getCapabilityHeatmap,
  getCollaborationNetwork,
  getStageDistribution,
  getMonthlyTrend,
  getCompanyPerformance,
  getFullAnalytics,
};
