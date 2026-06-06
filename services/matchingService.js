const Company = require("../models/Company");
const Requirement = require("../models/Requirement");
const { collaborationFacade } = require("./collaboration");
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
  return collaborationFacade.matching.checkSpecificationsMatch(
    companyCapability,
    requirement,
    companyDescription,
  );
};

const calculateMatchScore = (company, requirement) => {
  return collaborationFacade.calculateMatchScore(company, requirement);
};

const findMatchingCompanies = async (requirementId, limit = 5) => {
  return await collaborationFacade.matchCompaniesForRequirement(
    requirementId,
    limit,
  );
};

const findMatchingRequirements = async (companyId, limit = 10) => {
  return await collaborationFacade.matchRequirementsForCompany(
    companyId,
    limit,
  );
};

const getMatchRecommendations = async (requirementId) => {
  return await collaborationFacade.getMatchRecommendations(requirementId);
};

module.exports = {
  calculateMatchScore,
  findMatchingCompanies,
  findMatchingRequirements,
  getMatchRecommendations,
  checkSpecificationsMatch,
};
