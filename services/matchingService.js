const Company = require("../models/Company");
const Requirement = require("../models/Requirement");
const { filterCompaniesByCapacity } = require("./capacityService");
const { checkCanAcceptNewOrders } = require("./creditService");
const {
  CREDIT_LEVEL_NAMES,
  RISK_STATUS_NAMES,
} = require("../config/constants");

const toStr = (v) => (v == null ? null : String(v));

const checkSpecificationsMatch = (
  companyCapability,
  requirement,
  companyDescription = "",
) => {
  const reqSpecs = (requirement.specifications || []).map((s) =>
    String(s).toLowerCase().trim(),
  );
  if (reqSpecs.length === 0) return true;

  const capDesc = String(companyCapability.description || "").toLowerCase();
  const compDesc = String(companyDescription || "").toLowerCase();
  const combinedText = `${capDesc} ${compDesc}`;

  let matchedCount = 0;
  for (const spec of reqSpecs) {
    if (spec && combinedText.includes(spec)) {
      matchedCount++;
    }
  }

  if (reqSpecs.length <= 2) {
    return matchedCount >= 1;
  }
  return matchedCount >= Math.ceil(reqSpecs.length * 0.3);
};

const calculateMatchScore = (company, requirement) => {
  let score = 0;

  const capability = (company.capabilities || []).find(
    (c) => c.type === requirement.capabilityNeeded,
  );
  if (!capability) return 0;

  if (!checkSpecificationsMatch(capability, requirement, company.description)) {
    return 0;
  }

  score += 30;

  if (capability.capacity >= requirement.quantity) {
    score += 15;
  } else {
    score += (capability.capacity / requirement.quantity) * 15;
  }

  const deliveryDays =
    (new Date(requirement.deliveryDate) - new Date()) / (1000 * 60 * 60 * 24);
  if (deliveryDays > 30) {
    score += 10;
  } else if (deliveryDays > 14) {
    score += 7;
  } else if (deliveryDays > 7) {
    score += 4;
  }

  if (company.totalOrdersCompleted > 10) {
    score += 8;
  } else if (company.totalOrdersCompleted > 5) {
    score += 5;
  } else if (company.totalOrdersCompleted > 0) {
    score += 2;
  }

  const completionRate =
    company.totalOrdersReceived > 0
      ? (company.totalOrdersCompleted / company.totalOrdersReceived) * 100
      : 100;
  if (completionRate >= 95) {
    score += 7;
  } else if (completionRate >= 85) {
    score += 5;
  } else if (completionRate >= 70) {
    score += 3;
  }

  const creditScore = company.creditScore || 80;
  if (creditScore >= 90) {
    score += 20;
  } else if (creditScore >= 80) {
    score += 15;
  } else if (creditScore >= 70) {
    score += 10;
  } else if (creditScore >= 60) {
    score += 5;
  } else {
    score += 0;
  }

  if (requirement.tags && requirement.tags.length > 0) {
    const companyTags = (company.description || "").toLowerCase();
    const matchedTags = requirement.tags.filter((tag) =>
      companyTags.includes(tag.toLowerCase()),
    ).length;
    score += (matchedTags / requirement.tags.length) * 3;
  }

  return Math.min(Math.round(score), 100);
};

const findMatchingCompanies = async (requirementId, limit = 5) => {
  const reqId = toStr(requirementId);
  const requirement = await Requirement.findById(reqId);
  if (!requirement) {
    throw new Error("Requirement not found");
  }

  if (requirement.status !== "open") {
    throw new Error("Requirement is not open for matching");
  }

  const capableCompanies = await Company.find({
    status: "active",
    "capabilities.type": requirement.capabilityNeeded,
  });

  let filtered = capableCompanies.filter(
    (c) => toStr(c._id) !== toStr(requirement.companyId),
  );

  filtered = filtered.filter((company) => {
    const capability = (company.capabilities || []).find(
      (c) => c.type === requirement.capabilityNeeded,
    );
    return (
      capability &&
      checkSpecificationsMatch(capability, requirement, company.description)
    );
  });

  const eligibleByCredit = [];
  for (const company of filtered) {
    const check = await checkCanAcceptNewOrders(company._id);
    if (check.canAccept) {
      eligibleByCredit.push(company);
    }
  }

  const eligibleCompanies = await filterCompaniesByCapacity(
    eligibleByCredit,
    requirement.capabilityNeeded,
    requirement.quantity,
  );

  const scoredCompanies = eligibleCompanies
    .map((company) => ({
      ...company,
      matchScore: calculateMatchScore(company, requirement),
    }))
    .filter((c) => c.matchScore > 0);

  scoredCompanies.sort((a, b) => b.matchScore - a.matchScore);

  return scoredCompanies.slice(0, limit);
};

const findMatchingRequirements = async (companyId, limit = 10) => {
  const cid = toStr(companyId);
  const company = await Company.findById(cid);
  if (!company) {
    throw new Error("Company not found");
  }

  const creditCheck = await checkCanAcceptNewOrders(cid);
  if (!creditCheck.canAccept) {
    throw new Error(`当前企业无法承接新订单：${creditCheck.reason}`);
  }

  const capabilityTypes = (company.capabilities || []).map((c) => c.type);

  const openRequirements = await Requirement.find({
    status: "open",
    capabilityNeeded: { $in: capabilityTypes },
  }).populate("companyId", "name shortName");

  let filtered = openRequirements.filter(
    (r) => toStr(r.companyId && (r.companyId._id || r.companyId)) !== cid,
  );

  filtered = filtered.filter((requirement) => {
    const capability = (company.capabilities || []).find(
      (c) => c.type === requirement.capabilityNeeded,
    );
    return (
      capability &&
      checkSpecificationsMatch(capability, requirement, company.description)
    );
  });

  const scoredRequirements = [];
  for (const requirement of filtered) {
    const capability = (company.capabilities || []).find(
      (c) => c.type === requirement.capabilityNeeded,
    );
    if (!capability) continue;

    const { filterCompaniesByCapacity } = require("./capacityService");
    const eligible = await filterCompaniesByCapacity(
      [company],
      requirement.capabilityNeeded,
      requirement.quantity,
    );

    if (eligible.length > 0) {
      const score = calculateMatchScore(company, requirement);
      if (score > 0) {
        const obj = requirement.toObject
          ? requirement.toObject()
          : { ...requirement };
        scoredRequirements.push({
          ...obj,
          matchScore: score,
        });
      }
    }
  }

  scoredRequirements.sort((a, b) => b.matchScore - a.matchScore);

  return scoredRequirements.slice(0, limit);
};

const getMatchRecommendations = async (requirementId) => {
  const matches = await findMatchingCompanies(requirementId, 5);
  return matches.map((match) => {
    const caps = match.capabilities || [];
    const cap = caps.find((c) => c.type === match.capabilityType) || caps[0];
    const creditLevelName = CREDIT_LEVEL_NAMES[match.creditLevel] || "一般";
    const riskStatusName = RISK_STATUS_NAMES[match.riskStatus] || "正常";
    return {
      companyId: toStr(match._id),
      companyName: match.name,
      companyShortName: match.shortName,
      matchScore: match.matchScore,
      capability: cap,
      capacityInfo: match.capacityInfo,
      contactPerson: match.contactPerson,
      contactPhone: match.contactPhone,
      creditScore: match.creditScore,
      creditLevel: match.creditLevel,
      creditLevelName,
      riskStatus: match.riskStatus,
      riskStatusName,
      recommendedMessage: `匹配度 ${match.matchScore}%，信用分${match.creditScore}(${creditLevelName})，${match.capacityInfo.availableCapacity} ${match.capacityInfo.unit} 产能可用`,
    };
  });
};

module.exports = {
  calculateMatchScore,
  findMatchingCompanies,
  findMatchingRequirements,
  getMatchRecommendations,
  checkSpecificationsMatch,
};
