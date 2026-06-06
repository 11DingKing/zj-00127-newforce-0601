const CollaborationEvaluation = require("../models/CollaborationEvaluation");
const CompanyCredit = require("../models/CompanyCredit");
const Company = require("../models/Company");
const CollaborationOrder = require("../models/CollaborationOrder");
const {
  DEFAULT_CREDIT_SCORE,
  MAX_CREDIT_SCORE,
  MIN_CREDIT_SCORE,
  CREDIT_THRESHOLDS,
  EVALUATION_DIMENSIONS,
  EVALUATION_MIN_SCORE,
  EVALUATION_MAX_SCORE,
  RESTRICT_NEW_ORDER_CREDIT,
  ANOMALY_LIMITS,
} = require("../config/constants");

const toStr = (v) => (v == null ? null : String(v));

const determineCreditLevel = (score) => {
  if (score >= CREDIT_THRESHOLDS.excellent) return "excellent";
  if (score >= CREDIT_THRESHOLDS.good) return "good";
  if (score >= CREDIT_THRESHOLDS.normal) return "normal";
  if (score >= CREDIT_THRESHOLDS.warning) return "warning";
  return "restricted";
};

const clampScore = (score) => {
  return Math.max(MIN_CREDIT_SCORE, Math.min(MAX_CREDIT_SCORE, score));
};

const getOrCreateCompanyCredit = async (companyId) => {
  const cid = toStr(companyId);
  let credit = await CompanyCredit.findOne({ companyId: cid });
  if (!credit) {
    credit = new CompanyCredit({
      companyId: cid,
      creditScore: DEFAULT_CREDIT_SCORE,
      creditLevel: determineCreditLevel(DEFAULT_CREDIT_SCORE),
    });
    await credit.save();
  }
  return credit;
};

const syncCompanyCreditToCompany = async (companyId) => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);
  const company = await Company.findById(cid);
  if (company) {
    company.creditScore = credit.creditScore;
    company.creditLevel = credit.creditLevel;
    company.riskStatus = credit.riskStatus;
    company.totalEvaluations = credit.totalEvaluations;
    company.totalAnomalies = credit.totalAnomalies;
    company.canAcceptNewOrders =
      credit.creditScore >= RESTRICT_NEW_ORDER_CREDIT &&
      credit.riskStatus !== "suspended" &&
      credit.riskStatus !== "observation";
    if (credit.riskStatus === "observation") {
      company.placedOnObservationAt = credit.placedOnObservationAt;
    }
    if (credit.riskStatus === "suspended") {
      company.suspendedAt = credit.suspendedAt;
    }
    await company.save();
  }
  return credit;
};

const createEvaluation = async (evaluationData) => {
  const {
    orderId,
    evaluatorCompanyId,
    evaluatedCompanyId,
    role,
    dimensionScores,
    comment,
    tags,
    isAnonymous,
    operator = "system",
  } = evaluationData;

  const oid = toStr(orderId);
  const evaluatorId = toStr(evaluatorCompanyId);
  const evaluatedId = toStr(evaluatedCompanyId);

  const order = await CollaborationOrder.findById(oid);
  if (!order) {
    throw new Error("Order not found");
  }

  if (order.currentStage !== "completed") {
    throw new Error("Can only evaluate completed orders");
  }

  const existing = await CollaborationEvaluation.findOne({
    orderId: oid,
    evaluatorCompanyId: evaluatorId,
    evaluatedCompanyId: evaluatedId,
  });
  if (existing) {
    throw new Error("Evaluation already exists for this order and evaluator");
  }

  if (!Array.isArray(dimensionScores) || dimensionScores.length === 0) {
    throw new Error("Dimension scores are required");
  }

  for (const ds of dimensionScores) {
    if (!EVALUATION_DIMENSIONS.includes(ds.dimension)) {
      throw new Error(`Invalid dimension: ${ds.dimension}`);
    }
    if (ds.score < EVALUATION_MIN_SCORE || ds.score > EVALUATION_MAX_SCORE) {
      throw new Error(
        `Score must be between ${EVALUATION_MIN_SCORE} and ${EVALUATION_MAX_SCORE}`,
      );
    }
  }

  const overallScore =
    dimensionScores.reduce((sum, d) => sum + d.score, 0) /
    dimensionScores.length;

  const evaluation = new CollaborationEvaluation({
    orderId: oid,
    evaluatorCompanyId: evaluatorId,
    evaluatedCompanyId: evaluatedId,
    role,
    dimensionScores,
    overallScore: Math.round(overallScore * 10) / 10,
    comment: comment || "",
    tags: tags || [],
    isAnonymous: !!isAnonymous,
    status: "published",
  });

  await evaluation.save();
  await recalculateCompanyCredit(evaluatedId, evaluation, operator);

  return evaluation;
};

const recalculateCompanyCredit = async (
  companyId,
  newEvaluation = null,
  operator = "system",
) => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);

  const allEvaluations = await CollaborationEvaluation.find({
    evaluatedCompanyId: cid,
    status: { $in: ["published", "resolved"] },
  });

  credit.totalEvaluations = allEvaluations.length;
  credit.totalEvaluationsAsSupplier = allEvaluations.filter(
    (e) => e.role === "buyer",
  ).length;
  credit.totalEvaluationsAsBuyer = allEvaluations.filter(
    (e) => e.role === "supplier",
  ).length;

  const dimSums = {};
  const dimCounts = {};
  EVALUATION_DIMENSIONS.forEach((d) => {
    dimSums[d] = 0;
    dimCounts[d] = 0;
  });

  allEvaluations.forEach((evalItem) => {
    (evalItem.dimensionScores || []).forEach((ds) => {
      if (EVALUATION_DIMENSIONS.includes(ds.dimension)) {
        dimSums[ds.dimension] += ds.score;
        dimCounts[ds.dimension] += 1;
      }
    });
  });

  const dimensionBreakdown = EVALUATION_DIMENSIONS.map((d) => ({
    dimension: d,
    avgScore: dimCounts[d] > 0 ? dimSums[d] / dimCounts[d] : 0,
    count: dimCounts[d],
  }));

  credit.dimensionBreakdown = dimensionBreakdown;

  if (dimCounts.quality > 0)
    credit.avgQualityScore = dimSums.quality / dimCounts.quality;
  if (dimCounts.timeliness > 0)
    credit.avgTimelinessScore = dimSums.timeliness / dimCounts.timeliness;
  if (dimCounts.cooperation > 0)
    credit.avgCooperationScore = dimSums.cooperation / dimCounts.cooperation;

  if (allEvaluations.length > 0) {
    const avgOverall =
      allEvaluations.reduce((sum, e) => sum + (e.overallScore || 3), 0) /
      allEvaluations.length;
    const evaluationComponent =
      ((avgOverall - EVALUATION_MIN_SCORE) /
        (EVALUATION_MAX_SCORE - EVALUATION_MIN_SCORE)) *
      40;

    let anomalyPenalty = 0;
    if (credit.anomaliesLast30Days >= ANOMALY_LIMITS.warning) {
      anomalyPenalty = Math.min(20, credit.anomaliesLast30Days * 3);
    }

    const baseScore = DEFAULT_CREDIT_SCORE;
    const historyBonus = Math.min(
      10,
      (credit.totalEvaluationsAsSupplier / 10) * 5,
    );

    let newScore =
      baseScore + evaluationComponent + historyBonus - anomalyPenalty;
    newScore = clampScore(newScore);

    const oldScore = credit.creditScore;
    credit.creditScore = Math.round(newScore);
    credit.creditLevel = determineCreditLevel(credit.creditScore);

    if (
      newEvaluation &&
      (!credit.creditHistory ||
        !credit.creditHistory.some(
          (h) => h.relatedId === toStr(newEvaluation._id),
        ))
    ) {
      (credit.creditHistory ||= []).push({
        date: new Date().toISOString(),
        score: credit.creditScore,
        reason: `收到${newEvaluation.role === "buyer" ? "采购方" : "供应方"}评价，综合评分${newEvaluation.overallScore}`,
        sourceType: "evaluation",
        relatedId: toStr(newEvaluation._id),
      });
    }

    if (credit.creditScore < RESTRICT_NEW_ORDER_CREDIT) {
      credit.canAcceptNewOrders = false;
    }
  }

  credit.lastEvaluatedAt = new Date().toISOString();
  credit.lastCreditUpdateAt = new Date().toISOString();

  await credit.save();
  await syncCompanyCreditToCompany(cid);

  return credit;
};

const adjustCreditScore = async (
  companyId,
  adjustment,
  reason,
  operator = "system",
) => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);

  const oldScore = credit.creditScore;
  const newScore = clampScore(oldScore + adjustment);
  credit.creditScore = newScore;
  credit.creditLevel = determineCreditLevel(newScore);
  credit.lastCreditUpdateAt = new Date().toISOString();

  (credit.creditHistory ||= []).push({
    date: new Date().toISOString(),
    score: newScore,
    reason,
    sourceType: adjustment < 0 ? "anomaly" : "adjustment",
  });

  await credit.save();
  await syncCompanyCreditToCompany(cid);

  return credit;
};

const getCompanyCredit = async (companyId) => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);
  return credit;
};

const getCompanyEvaluations = async (
  companyId,
  role = "all",
  page = 1,
  limit = 20,
) => {
  const cid = toStr(companyId);
  let query = { evaluatedCompanyId: cid };
  if (role === "supplier") {
    query.role = "buyer";
  } else if (role === "buyer") {
    query.role = "supplier";
  }

  const evaluations = await CollaborationEvaluation.find(query)
    .populate("evaluatorCompanyId", "name shortName")
    .populate("orderId", "orderNumber title")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await CollaborationEvaluation.countDocuments(query);

  return {
    evaluations,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const getOrderEvaluations = async (orderId) => {
  const oid = toStr(orderId);
  const evaluations = await CollaborationEvaluation.find({ orderId: oid })
    .populate("evaluatorCompanyId", "name shortName")
    .populate("evaluatedCompanyId", "name shortName");
  return evaluations;
};

const checkCanAcceptNewOrders = async (companyId) => {
  const cid = toStr(companyId);
  const credit = await getOrCreateCompanyCredit(cid);
  return {
    canAccept:
      credit.creditScore >= RESTRICT_NEW_ORDER_CREDIT &&
      credit.riskStatus !== "suspended" &&
      credit.riskStatus !== "observation",
    creditScore: credit.creditScore,
    creditLevel: credit.creditLevel,
    riskStatus: credit.riskStatus,
    reason:
      credit.creditScore < RESTRICT_NEW_ORDER_CREDIT
        ? `信用分(${credit.creditScore})低于限制阈值(${RESTRICT_NEW_ORDER_CREDIT})`
        : credit.riskStatus === "suspended"
          ? "企业处于暂停撮合状态"
          : credit.riskStatus === "observation"
            ? "企业处于观察名单"
            : "",
  };
};

module.exports = {
  createEvaluation,
  recalculateCompanyCredit,
  adjustCreditScore,
  getCompanyCredit,
  getCompanyEvaluations,
  getOrderEvaluations,
  checkCanAcceptNewOrders,
  getOrCreateCompanyCredit,
  syncCompanyCreditToCompany,
  determineCreditLevel,
  clampScore,
};
