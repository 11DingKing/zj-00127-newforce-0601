const CollaborationOrder = require("../models/CollaborationOrder");
const Requirement = require("../models/Requirement");
const Company = require("../models/Company");
const PerformanceAnomaly = require("../models/PerformanceAnomaly");
const CollaborationEvaluation = require("../models/CollaborationEvaluation");
const CompanyCredit = require("../models/CompanyCredit");
const {
  CAPABILITY_NAMES,
  STAGE_NAMES,
  CREDIT_LEVELS,
  CREDIT_LEVEL_NAMES,
  ANOMALY_TYPES,
  ANOMALY_TYPE_NAMES,
  RISK_STATUS,
  RISK_STATUS_NAMES,
} = require("../config/constants");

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

  const fulfilledOrders = await CollaborationOrder.countDocuments({
    currentStage: "completed",
  });
  const closedOrders = completedOrders + terminatedOrders;
  const fulfillmentRate =
    closedOrders > 0
      ? ((fulfilledOrders / closedOrders) * 100).toFixed(2)
      : totalOrders > 0
        ? ((fulfilledOrders / totalOrders) * 100).toFixed(2)
        : 0;

  const totalAnomalies = await PerformanceAnomaly.countDocuments({});
  const unresolvedAnomalies = await PerformanceAnomaly.countDocuments({
    isResolved: false,
  });
  const companiesOnWatch = await CompanyCredit.countDocuments({
    riskStatus: { $in: ["observation", "suspended"] },
  });

  const avgCredit = await getAverageCreditScore();

  return {
    totalCompanies,
    totalRequirements,
    totalOrders,
    activeOrders,
    completedOrders,
    terminatedOrders,
    successRate: Number(successRate),
    fulfillmentRate: Number(fulfillmentRate),
    totalAnomalies,
    unresolvedAnomalies,
    companiesOnWatch,
    averageCreditScore: avgCredit,
  };
};

const getAverageCreditScore = async () => {
  const credits = await CompanyCredit.find({});
  if (credits.length === 0) return 80;
  const sum = credits.reduce((s, c) => s + (c.creditScore || 0), 0);
  return Math.round((sum / credits.length) * 100) / 100;
};

const getFulfillmentRateStats = async (months = 6) => {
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
  ]);

  const monthly = [];
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date();
    date.setMonth(date.getMonth() - i);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    const monthOrders = orders.filter((o) => {
      const d = new Date(o.createdAt);
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });

    const completed = monthOrders.filter(
      (o) => o.currentStage === "completed",
    ).length;
    const terminated = monthOrders.filter(
      (o) => o.currentStage === "terminated",
    ).length;
    const closed = completed + terminated;

    monthly.push({
      month: `${year}-${String(month).padStart(2, "0")}`,
      totalOrders: monthOrders.length,
      completedOrders: completed,
      terminatedOrders: terminated,
      fulfillmentRate:
        closed > 0
          ? Number(((completed / closed) * 100).toFixed(2))
          : monthOrders.length > 0
            ? Number(((completed / monthOrders.length) * 100).toFixed(2))
            : 0,
    });
  }

  const allCompleted = orders.filter(
    (o) => o.currentStage === "completed",
  ).length;
  const allTerminated = orders.filter(
    (o) => o.currentStage === "terminated",
  ).length;
  const allClosed = allCompleted + allTerminated;

  return {
    overallFulfillmentRate:
      allClosed > 0
        ? Number(((allCompleted / allClosed) * 100).toFixed(2))
        : orders.length > 0
          ? Number(((allCompleted / orders.length) * 100).toFixed(2))
          : 100,
    totalOrdersInPeriod: orders.length,
    completedOrdersInPeriod: allCompleted,
    terminatedOrdersInPeriod: allTerminated,
    monthly,
  };
};

const getCreditDistribution = async () => {
  const credits = await CompanyCredit.find({}).populate(
    "companyId",
    "name shortName industry",
  );

  const distribution = {};
  CREDIT_LEVELS.forEach((level) => {
    distribution[level] = {
      name: CREDIT_LEVEL_NAMES[level],
      count: 0,
      companies: [],
    };
  });

  credits.forEach((credit) => {
    const level = credit.creditLevel || "normal";
    if (distribution[level]) {
      distribution[level].count += 1;
      const companyObj = credit.companyId
        ? credit.companyId.toObject
          ? credit.companyId.toObject()
          : credit.companyId
        : null;
      if (companyObj) {
        distribution[level].companies.push({
          companyId: toStr(companyObj._id),
          name: companyObj.name,
          shortName: companyObj.shortName,
          industry: companyObj.industry,
          creditScore: credit.creditScore,
          riskStatus: credit.riskStatus,
        });
      }
    }
  });

  const riskDistribution = {};
  RISK_STATUS.forEach((status) => {
    riskDistribution[status] = {
      name: RISK_STATUS_NAMES[status],
      count: credits.filter((c) => c.riskStatus === status).length,
    };
  });

  const scoreRanges = [
    { range: "90-100", min: 90, max: 100, label: "优秀(90+)" },
    { range: "80-89", min: 80, max: 89, label: "良好(80-89)" },
    { range: "60-79", min: 60, max: 79, label: "一般(60-79)" },
    { range: "40-59", min: 40, max: 59, label: "预警(40-59)" },
    { range: "0-39", min: 0, max: 39, label: "受限(<40)" },
  ];

  const scoreDistribution = scoreRanges.map((r) => ({
    ...r,
    count: credits.filter(
      (c) => (c.creditScore || 0) >= r.min && (c.creditScore || 0) <= r.max,
    ).length,
  }));

  return {
    totalCompanies: credits.length,
    averageScore: await getAverageCreditScore(),
    byLevel: distribution,
    byRiskStatus: riskDistribution,
    byScoreRange: scoreDistribution,
  };
};

const getAnomalyStats = async (days = 30) => {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const allAnomalies = await PerformanceAnomaly.find({
    detectedAt: { $gte: startDate.toISOString() },
  }).populate("companyId", "name shortName");

  const byType = {};
  ANOMALY_TYPES.forEach((type) => {
    byType[type] = {
      name: ANOMALY_TYPE_NAMES[type],
      count: 0,
      resolved: 0,
      unresolved: 0,
    };
  });

  allAnomalies.forEach((a) => {
    if (byType[a.anomalyType]) {
      byType[a.anomalyType].count += 1;
      if (a.isResolved) {
        byType[a.anomalyType].resolved += 1;
      } else {
        byType[a.anomalyType].unresolved += 1;
      }
    }
  });

  const byStage = {};
  Object.keys(STAGE_NAMES).forEach((stage) => {
    byStage[stage] = {
      name: STAGE_NAMES[stage],
      count: 0,
    };
  });

  allAnomalies.forEach((a) => {
    if (a.stage && byStage[a.stage]) {
      byStage[a.stage].count += 1;
    }
  });

  const highIncidenceStages = Object.entries(byStage)
    .map(([key, val]) => ({ stage: key, ...val }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);

  const byCompany = {};
  allAnomalies.forEach((a) => {
    const cid = toStr(a.companyId && (a.companyId._id || a.companyId));
    if (!cid) return;
    if (!byCompany[cid]) {
      const companyObj = a.companyId
        ? a.companyId.toObject
          ? a.companyId.toObject()
          : a.companyId
        : null;
      byCompany[cid] = {
        companyId: cid,
        companyName: companyObj ? companyObj.name : "Unknown",
        companyShortName: companyObj ? companyObj.shortName : "Unknown",
        total: 0,
        unresolved: 0,
      };
    }
    byCompany[cid].total += 1;
    if (!a.isResolved) byCompany[cid].unresolved += 1;
  });

  const topCompanies = Object.values(byCompany)
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  return {
    period: `${days}天`,
    totalAnomalies: allAnomalies.length,
    resolvedCount: allAnomalies.filter((a) => a.isResolved).length,
    unresolvedCount: allAnomalies.filter((a) => !a.isResolved).length,
    resolutionRate:
      allAnomalies.length > 0
        ? Number(
            (
              (allAnomalies.filter((a) => a.isResolved).length /
                allAnomalies.length) *
              100
            ).toFixed(2),
          )
        : 0,
    byType,
    byStage,
    highIncidenceStages,
    topOffendingCompanies: topCompanies,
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

  const anomalies = await PerformanceAnomaly.countDocuments({
    companyId: cid,
  });
  const unresolvedAnomalies = await PerformanceAnomaly.countDocuments({
    companyId: cid,
    isResolved: false,
  });

  const CompanyCredit = require("../models/CompanyCredit");
  const credit = await CompanyCredit.findOne({ companyId: cid });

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
    totalAnomalies: anomalies,
    unresolvedAnomalies,
    creditScore: credit ? credit.creditScore : 80,
    creditLevel: credit ? credit.creditLevel : "good",
    riskStatus: credit ? credit.riskStatus : "normal",
  };
};

const getCreditRiskAnalytics = async () => {
  const [fulfillment, creditDist, anomalyStats] = await Promise.all([
    getFulfillmentRateStats(6),
    getCreditDistribution(),
    getAnomalyStats(30),
  ]);

  return {
    fulfillmentRateStats: fulfillment,
    creditDistribution: creditDist,
    anomalyAnalytics: anomalyStats,
    generatedAt: new Date(),
  };
};

const getFullAnalytics = async () => {
  const [
    overview,
    heatmap,
    network,
    stageDistribution,
    monthlyTrend,
    creditRisk,
  ] = await Promise.all([
    getOverviewStats(),
    getCapabilityHeatmap(),
    getCollaborationNetwork(),
    getStageDistribution(),
    getMonthlyTrend(),
    getCreditRiskAnalytics(),
  ]);

  return {
    overview,
    capabilityHeatmap: heatmap,
    collaborationNetwork: network,
    stageDistribution,
    monthlyTrend,
    creditRisk,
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
  getFulfillmentRateStats,
  getCreditDistribution,
  getAnomalyStats,
  getCreditRiskAnalytics,
  getAverageCreditScore,
};
