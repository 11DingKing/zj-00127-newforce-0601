const Company = require('../models/Company');
const Requirement = require('../models/Requirement');
const { filterCompaniesByCapacity } = require('./capacityService');

const calculateMatchScore = (company, requirement) => {
  let score = 0;
  
  const capability = company.capabilities.find(c => c.type === requirement.capabilityNeeded);
  if (!capability) return 0;

  score += 40;

  if (capability.capacity >= requirement.quantity) {
    score += 20;
  } else {
    score += (capability.capacity / requirement.quantity) * 20;
  }

  const deliveryDays = (new Date(requirement.deliveryDate) - new Date()) / (1000 * 60 * 60 * 24);
  if (deliveryDays > 30) {
    score += 15;
  } else if (deliveryDays > 14) {
    score += 10;
  } else if (deliveryDays > 7) {
    score += 5;
  }

  if (company.totalOrdersCompleted > 10) {
    score += 10;
  } else if (company.totalOrdersCompleted > 5) {
    score += 7;
  } else if (company.totalOrdersCompleted > 0) {
    score += 3;
  }

  const completionRate = company.totalOrdersReceived > 0 
    ? (company.totalOrdersCompleted / company.totalOrdersReceived) * 100 
    : 100;
  if (completionRate >= 95) {
    score += 10;
  } else if (completionRate >= 85) {
    score += 7;
  } else if (completionRate >= 70) {
    score += 4;
  }

  if (requirement.tags && requirement.tags.length > 0) {
    const companyTags = (company.description || '').toLowerCase();
    const matchedTags = requirement.tags.filter(tag => 
      companyTags.includes(tag.toLowerCase())
    ).length;
    score += (matchedTags / requirement.tags.length) * 5;
  }

  return Math.min(Math.round(score), 100);
};

const findMatchingCompanies = async (requirementId, limit = 5) => {
  const requirement = await Requirement.findById(requirementId);
  if (!requirement) {
    throw new Error('Requirement not found');
  }

  if (requirement.status !== 'open') {
    throw new Error('Requirement is not open for matching');
  }

  const capableCompanies = await Company.find({
    status: 'active',
    'capabilities.type': requirement.capabilityNeeded,
    _id: { $ne: requirement.companyId }
  });

  const eligibleCompanies = await filterCompaniesByCapacity(
    capableCompanies,
    requirement.capabilityNeeded,
    requirement.quantity
  );

  const scoredCompanies = eligibleCompanies.map(company => ({
    ...company,
    matchScore: calculateMatchScore(company, requirement)
  }));

  scoredCompanies.sort((a, b) => b.matchScore - a.matchScore);

  return scoredCompanies.slice(0, limit);
};

const findMatchingRequirements = async (companyId, limit = 10) => {
  const company = await Company.findById(companyId);
  if (!company) {
    throw new Error('Company not found');
  }

  const capabilityTypes = company.capabilities.map(c => c.type);

  const openRequirements = await Requirement.find({
    status: 'open',
    capabilityNeeded: { $in: capabilityTypes },
    companyId: { $ne: companyId }
  }).populate('companyId', 'name shortName');

  const scoredRequirements = [];
  for (const requirement of openRequirements) {
    const capability = company.capabilities.find(c => c.type === requirement.capabilityNeeded);
    if (!capability) continue;

    const { filterCompaniesByCapacity } = require('./capacityService');
    const eligible = await filterCompaniesByCapacity(
      [company],
      requirement.capabilityNeeded,
      requirement.quantity
    );

    if (eligible.length > 0) {
      scoredRequirements.push({
        ...requirement.toObject(),
        matchScore: calculateMatchScore(company, requirement)
      });
    }
  }

  scoredRequirements.sort((a, b) => b.matchScore - a.matchScore);

  return scoredRequirements.slice(0, limit);
};

const getMatchRecommendations = async (requirementId) => {
  const matches = await findMatchingCompanies(requirementId, 5);
  return matches.map(match => ({
    companyId: match._id,
    companyName: match.name,
    companyShortName: match.shortName,
    matchScore: match.matchScore,
    capability: match.capabilities.find(c => c.type === match.capabilityType),
    capacityInfo: match.capacityInfo,
    contactPerson: match.contactPerson,
    contactPhone: match.contactPhone,
    recommendedMessage: `匹配度 ${match.matchScore}%，${match.capacityInfo.availableCapacity} ${match.capacityInfo.unit} 产能可用`
  }));
};

module.exports = {
  calculateMatchScore,
  findMatchingCompanies,
  findMatchingRequirements,
  getMatchRecommendations
};
