const Company = require("../../models/Company");
const Requirement = require("../../models/Requirement");
const capacityLedger = require("./CapacityLedger");
const { checkCanAcceptNewOrders } = require("../creditService");
const {
  CREDIT_LEVEL_NAMES,
  RISK_STATUS_NAMES,
} = require("../../config/constants");

const toStr = (v) => (v == null ? null : String(v));

const DEFAULT_WEIGHTS = {
  capability: 30,
  capacity: 15,
  deliveryTime: 10,
  orderHistory: 8,
  completionRate: 7,
  creditScore: 20,
  tags: 3,
};

const WEIGHT_TOTAL = Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0);

class MatchingEngine {
  constructor(weights = {}) {
    this.weights = { ...DEFAULT_WEIGHTS, ...weights };
  }

  setWeights(weights) {
    this.weights = { ...this.weights, ...weights };
  }

  getWeights() {
    return { ...this.weights };
  }

  checkSpecificationsMatch(
    companyCapability,
    requirement,
    companyDescription = "",
  ) {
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
  }

  _scoreCapability(company, requirement) {
    const capability = (company.capabilities || []).find(
      (c) => c.type === requirement.capabilityNeeded,
    );
    if (!capability) return { pass: false, score: 0 };
    if (
      !this.checkSpecificationsMatch(
        capability,
        requirement,
        company.description,
      )
    ) {
      return { pass: false, score: 0 };
    }
    return { pass: true, score: this.weights.capability };
  }

  _scoreCapacity(company, requirement) {
    const capability = (company.capabilities || []).find(
      (c) => c.type === requirement.capabilityNeeded,
    );
    if (!capability) return 0;

    if (capability.capacity >= requirement.quantity) {
      return this.weights.capacity;
    }
    return (capability.capacity / requirement.quantity) * this.weights.capacity;
  }

  _scoreDeliveryTime(requirement) {
    const deliveryDays =
      (new Date(requirement.deliveryDate) - new Date()) / (1000 * 60 * 60 * 24);
    if (deliveryDays > 30) return this.weights.deliveryTime;
    if (deliveryDays > 14) return (this.weights.deliveryTime * 7) / 10;
    if (deliveryDays > 7) return (this.weights.deliveryTime * 4) / 10;
    return 0;
  }

  _scoreOrderHistory(company) {
    if (company.totalOrdersCompleted > 10) return this.weights.orderHistory;
    if (company.totalOrdersCompleted > 5)
      return (this.weights.orderHistory * 5) / 8;
    if (company.totalOrdersCompleted > 0)
      return (this.weights.orderHistory * 2) / 8;
    return 0;
  }

  _scoreCompletionRate(company) {
    const completionRate =
      company.totalOrdersReceived > 0
        ? (company.totalOrdersCompleted / company.totalOrdersReceived) * 100
        : 100;
    if (completionRate >= 95) return this.weights.completionRate;
    if (completionRate >= 85) return (this.weights.completionRate * 5) / 7;
    if (completionRate >= 70) return (this.weights.completionRate * 3) / 7;
    return 0;
  }

  _scoreCredit(company) {
    const creditScore = company.creditScore || 80;
    if (creditScore >= 90) return this.weights.creditScore;
    if (creditScore >= 80) return (this.weights.creditScore * 15) / 20;
    if (creditScore >= 70) return (this.weights.creditScore * 10) / 20;
    if (creditScore >= 60) return (this.weights.creditScore * 5) / 20;
    return 0;
  }

  _scoreTags(company, requirement) {
    if (!requirement.tags || requirement.tags.length === 0) return 0;
    const companyTags = (company.description || "").toLowerCase();
    const matchedTags = requirement.tags.filter((tag) =>
      companyTags.includes(tag.toLowerCase()),
    ).length;
    return (matchedTags / requirement.tags.length) * this.weights.tags;
  }

  calculateMatchScore(company, requirement) {
    const capResult = this._scoreCapability(company, requirement);
    if (!capResult.pass) return 0;

    let score = capResult.score;
    score += this._scoreCapacity(company, requirement);
    score += this._scoreDeliveryTime(requirement);
    score += this._scoreOrderHistory(company);
    score += this._scoreCompletionRate(company);
    score += this._scoreCredit(company);
    score += this._scoreTags(company, requirement);

    return Math.min(Math.round(score), 100);
  }

  getScoreBreakdown(company, requirement) {
    const capResult = this._scoreCapability(company, requirement);
    if (!capResult.pass) {
      return {
        totalScore: 0,
        passed: false,
        breakdown: { capability: 0 },
        weights: { ...this.weights },
      };
    }

    const breakdown = {
      capability: capResult.score,
      capacity: this._scoreCapacity(company, requirement),
      deliveryTime: this._scoreDeliveryTime(requirement),
      orderHistory: this._scoreOrderHistory(company),
      completionRate: this._scoreCompletionRate(company),
      creditScore: this._scoreCredit(company),
      tags: this._scoreTags(company, requirement),
    };

    const totalScore = Math.min(
      Math.round(Object.values(breakdown).reduce((a, b) => a + b, 0)),
      100,
    );

    return {
      totalScore,
      passed: true,
      breakdown,
      weights: { ...this.weights },
    };
  }

  async _filterByCredit(companies) {
    const eligible = [];
    for (const company of companies) {
      const check = await checkCanAcceptNewOrders(company._id);
      if (check.canAccept) {
        eligible.push(company);
      }
    }
    return eligible;
  }

  async findMatchingCompanies(requirementId, limit = 5) {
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
        this.checkSpecificationsMatch(
          capability,
          requirement,
          company.description,
        )
      );
    });

    const eligibleByCredit = await this._filterByCredit(filtered);
    const eligibleCompanies = await capacityLedger.filterCompanies(
      eligibleByCredit,
      requirement.capabilityNeeded,
      requirement.quantity,
    );

    const scoredCompanies = eligibleCompanies
      .map((company) => ({
        ...company,
        matchScore: this.calculateMatchScore(company, requirement),
      }))
      .filter((c) => c.matchScore > 0);

    scoredCompanies.sort((a, b) => b.matchScore - a.matchScore);
    return scoredCompanies.slice(0, limit);
  }

  async findMatchingRequirements(companyId, limit = 10) {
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
        this.checkSpecificationsMatch(
          capability,
          requirement,
          company.description,
        )
      );
    });

    const scoredRequirements = [];
    for (const requirement of filtered) {
      const eligible = await capacityLedger.filterCompanies(
        [company],
        requirement.capabilityNeeded,
        requirement.quantity,
      );
      if (eligible.length > 0) {
        const score = this.calculateMatchScore(company, requirement);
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
  }

  async getMatchRecommendations(requirementId) {
    const matches = await this.findMatchingCompanies(requirementId, 5);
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
  }
}

const matchingEngine = new MatchingEngine();

module.exports = matchingEngine;
module.exports.MatchingEngine = MatchingEngine;
module.exports.DEFAULT_WEIGHTS = DEFAULT_WEIGHTS;
