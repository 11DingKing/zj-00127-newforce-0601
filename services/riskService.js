const PerformanceAnomaly = require("../models/PerformanceAnomaly");
const CompanyCredit = require("../models/CompanyCredit");
const CollaborationOrder = require("../models/CollaborationOrder");
const {
  ANOMALY_TYPES,
  ANOMALY_SEVERITY,
  ANOMALY_CREDIT_IMPACT,
  ANOMALY_LIMITS,
  ANOMALY_TYPE_NAMES,
} = require("../config/constants");
const {
  getOrCreateCompanyCredit,
  syncCompanyCreditToCompany,
  adjustCreditScore,
  determineCreditLevel,
} = require("./creditService");

const toStr = (v) => (v == null ? null : String(v));

const determineSeverity = (anomalyType) => {
  const severityMap = {
    prototype_repeated_fail: "major",
    production_overdue: "major",
    delivery_overdue: "minor",
    acceptance_fail: "major",
    order_terminated: "critical",
  };
  return severityMap[anomalyType] || "minor";
};

const recordAnomaly = async (anomalyData) => {
  const {
    orderId,
    companyId,
    anomalyType,
    description,
    severity,
    stage,
    evidence,
    detectedBy = "system",
    relatedBatchNumber,
    relatedPrototypeNumber,
  } = anomalyData;

  const oid = toStr(orderId);
  const cid = toStr(companyId);

  if (!ANOMALY_TYPES.includes(anomalyType)) {
    throw new Error(`Invalid anomaly type: ${anomalyType}`);
  }

  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  const actualSeverity = severity || determineSeverity(anomalyType);
  if (!ANOMALY_SEVERITY.includes(actualSeverity)) {
    throw new Error(`Invalid severity: ${actualSeverity}`);
  }

  let baseImpact = ANOMALY_CREDIT_IMPACT[anomalyType] || 5;
  if (actualSeverity === "major") baseImpact = Math.round(baseImpact * 1.5);
  if (actualSeverity === "critical") baseImpact = Math.round(baseImpact * 2);

  const anomaly = new PerformanceAnomaly({
    orderId: oid,
    companyId: cid,
    anomalyType,
    severity: actualSeverity,
    stage: stage || order.currentStage,
    description: description || ANOMALY_TYPE_NAMES[anomalyType],
    evidence: evidence || [],
    detectedAt: new Date().toISOString(),
    detectedBy,
    impactOnCredit: baseImpact,
    relatedBatchNumber,
    relatedPrototypeNumber,
  });

  await anomaly.save();
  await applyAnomalyImpact(cid, anomaly);

  return anomaly;
};

const applyAnomalyImpact = async (companyId, anomaly) => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);

  credit.totalAnomalies = (credit.totalAnomalies || 0) + 1;
  credit.unresolvedAnomalies = (credit.unresolvedAnomalies || 0) + 1;

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const recentAnomalies = await PerformanceAnomaly.countDocuments({
    companyId: cid,
    detectedAt: { $gte: thirtyDaysAgo.toISOString() },
  });
  credit.anomaliesLast30Days = recentAnomalies;

  await credit.save();

  const reason = `发生履约异常：${ANOMALY_TYPE_NAMES[anomaly.anomalyType]}(${anomaly.severity === "minor" ? "轻微" : anomaly.severity === "major" ? "严重" : "重大"})`;
  await adjustCreditScore(
    cid,
    -anomaly.impactOnCredit,
    reason,
    anomaly.detectedBy || "system",
  );

  await updateRiskStatus(cid);

  return credit;
};

const updateRiskStatus = async (companyId, operator = "system") => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);

  const anomalies = credit.anomaliesLast30Days || 0;
  let newStatus = "normal";
  let reason = "";

  if (anomalies >= ANOMALY_LIMITS.suspended || credit.creditScore < 40) {
    newStatus = "suspended";
    reason = `近30天异常${anomalies}次或信用分低于40，触发暂停撮合`;
    credit.suspendedAt = new Date().toISOString();
    credit.suspensionReason = reason;
  } else if (
    anomalies >= ANOMALY_LIMITS.observation ||
    credit.creditScore < 50
  ) {
    newStatus = "observation";
    reason = `近30天异常${anomalies}次或信用分低于50，列入观察名单`;
    credit.placedOnObservationAt = new Date().toISOString();
    credit.observationReason = reason;
  } else if (anomalies >= ANOMALY_LIMITS.warning || credit.creditScore < 60) {
    newStatus = "warning";
    reason = `近30天异常${anomalies}次或信用分低于60，风险预警`;
  }

  if (newStatus !== credit.riskStatus) {
    credit.riskStatus = newStatus;
    credit.lastCreditUpdateAt = new Date().toISOString();
    (credit.creditHistory ||= []).push({
      date: new Date().toISOString(),
      score: credit.creditScore,
      reason: reason || `风控状态变更为${newStatus}`,
      sourceType: "anomaly",
    });
    await credit.save();
  }

  await syncCompanyCreditToCompany(cid);
  return credit;
};

const resolveAnomaly = async (
  anomalyId,
  resolutionNote,
  resolvedBy = "admin",
) => {
  const aid = toStr(anomalyId);
  const anomaly = await PerformanceAnomaly.findById(aid);
  if (!anomaly) {
    throw new Error("Anomaly not found");
  }

  anomaly.isResolved = true;
  anomaly.resolvedAt = new Date().toISOString();
  anomaly.resolvedBy = resolvedBy;
  anomaly.resolutionNote = resolutionNote || "";
  await anomaly.save();

  const credit = await getOrCreateCompanyCredit(anomaly.companyId);
  credit.unresolvedAnomalies = Math.max(
    0,
    (credit.unresolvedAnomalies || 0) - 1,
  );
  await credit.save();
  await syncCompanyCreditToCompany(anomaly.companyId);

  return anomaly;
};

const checkDeliveryOverdue = async (orderId) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) return [];

  const anomalies = [];
  const now = new Date();

  (order.deliveryBatches || []).forEach((batch) => {
    if (
      batch.status === "pending" &&
      batch.plannedDeliveryDate &&
      new Date(batch.plannedDeliveryDate) < now
    ) {
      const existing = PerformanceAnomaly.findOne({
        orderId: oid,
        companyId: order.supplierCompanyId,
        anomalyType: "delivery_overdue",
        relatedBatchNumber: batch.batchNumber,
        isResolved: false,
      });
      if (!existing) {
        anomalies.push({
          orderId: oid,
          companyId: order.supplierCompanyId,
          anomalyType: "delivery_overdue",
          description: `交付批次${batch.batchNumber}计划交付日期${batch.plannedDeliveryDate}已逾期`,
          stage: order.currentStage,
          relatedBatchNumber: batch.batchNumber,
        });
      }
    }
  });

  return anomalies;
};

const detectAndRecordAnomalies = async (orderId, context = {}) => {
  const oid = toStr(orderId);
  const order = await CollaborationOrder.findById(oid);
  if (!order) return [];

  const anomalies = [];

  if (
    context.event === "prototype_fail" &&
    order.prototypeRetries &&
    order.prototypeRetries >= 2
  ) {
    anomalies.push({
      orderId: oid,
      companyId: order.supplierCompanyId,
      anomalyType: "prototype_repeated_fail",
      description: `打样已失败${order.prototypeRetries}次，反复不达标`,
      stage: "prototyping",
      relatedPrototypeNumber: context.batchNumber,
    });
  }

  if (context.event === "delivery_rejected") {
    anomalies.push({
      orderId: oid,
      companyId: order.supplierCompanyId,
      anomalyType: "acceptance_fail",
      description: `交付批次${context.batchNumber}验收不合格`,
      stage: "delivery",
      relatedBatchNumber: context.batchNumber,
    });
  }

  if (
    context.event === "order_terminated" &&
    !context.reason?.includes("双方协商")
  ) {
    anomalies.push({
      orderId: oid,
      companyId: order.supplierCompanyId,
      anomalyType: "order_terminated",
      description: `订单异常终止：${context.reason || "未说明原因"}`,
      stage: order.currentStage,
    });
  }

  const overdueAnomalies = await checkDeliveryOverdue(oid);
  anomalies.push(...overdueAnomalies);

  const results = [];
  for (const a of anomalies) {
    try {
      const record = await recordAnomaly(a);
      results.push(record);
    } catch (e) {
      console.warn("Failed to record anomaly:", e.message);
    }
  }

  return results;
};

const getCompanyAnomalies = async (
  companyId,
  options = { isResolved: null, page: 1, limit: 20 },
) => {
  const cid = toStr(companyId);
  const { isResolved, page = 1, limit = 20 } = options;

  let query = { companyId: cid };
  if (isResolved !== null && isResolved !== undefined) {
    query.isResolved = !!isResolved;
  }

  const anomalies = await PerformanceAnomaly.find(query)
    .populate("orderId", "orderNumber title currentStage")
    .sort({ detectedAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await PerformanceAnomaly.countDocuments(query);

  return {
    anomalies,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const getOrderAnomalies = async (orderId) => {
  const oid = toStr(orderId);
  const anomalies = await PerformanceAnomaly.find({ orderId: oid })
    .populate("companyId", "name shortName")
    .sort({ detectedAt: -1 });
  return anomalies;
};

const getObservationList = async (page = 1, limit = 20) => {
  const query = {
    $or: [{ riskStatus: "observation" }, { riskStatus: "suspended" }],
  };

  const credits = await CompanyCredit.find(query)
    .populate("companyId", "name shortName industry contactPerson contactPhone")
    .sort({ updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await CompanyCredit.countDocuments(query);

  return {
    list: credits,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const removeFromObservation = async (companyId, reason, operator = "admin") => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);

  if (
    credit.riskStatus === "observation" ||
    credit.riskStatus === "suspended"
  ) {
    credit.riskStatus = "normal";
    credit.placedOnObservationAt = null;
    credit.observationReason = null;
    credit.suspendedAt = null;
    credit.suspensionReason = null;
    credit.lastCreditUpdateAt = new Date().toISOString();
    (credit.creditHistory ||= []).push({
      date: new Date().toISOString(),
      score: credit.creditScore,
      reason: reason || "移除观察名单/恢复撮合资格",
      sourceType: "adjustment",
    });
    await credit.save();
    await syncCompanyCreditToCompany(cid);
  }

  return credit;
};

module.exports = {
  recordAnomaly,
  resolveAnomaly,
  detectAndRecordAnomalies,
  checkDeliveryOverdue,
  getCompanyAnomalies,
  getOrderAnomalies,
  updateRiskStatus,
  getObservationList,
  removeFromObservation,
  determineSeverity,
};
