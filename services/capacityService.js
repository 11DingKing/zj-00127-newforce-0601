const Company = require('../models/Company');
const CollaborationOrder = require('../models/CollaborationOrder');

const CAPACITY_THRESHOLD = 0.9;

const calculateCompanyCapacity = async (companyId, capabilityType) => {
  const company = await Company.findById(companyId);
  if (!company) {
    throw new Error('Company not found');
  }

  const capability = company.capabilities.find(c => c.type === capabilityType);
  if (!capability) {
    throw new Error('Company does not have this capability');
  }

  const activeOrders = await CollaborationOrder.find({
    supplierCompanyId: companyId,
    capabilityType: capabilityType,
    status: 'active',
    currentStage: { $in: ['negotiation', 'prototyping', 'mass_production', 'delivery'] }
  });

  const committedCapacity = activeOrders.reduce((sum, order) => sum + order.totalQuantity, 0);

  return {
    totalCapacity: capability.capacity,
    committedCapacity,
    availableCapacity: capability.capacity - committedCapacity,
    utilizationRate: capability.capacity > 0 ? (committedCapacity / capability.capacity) * 100 : 0,
    unit: capability.unit,
    isNearCapacity: capability.capacity > 0 && (committedCapacity / capability.capacity) >= CAPACITY_THRESHOLD,
    canAcceptNewOrder: capability.capacity > 0 && (committedCapacity / capability.capacity) < CAPACITY_THRESHOLD
  };
};

const checkCapacityBeforeOrder = async (companyId, capabilityType, requiredQuantity) => {
  const capacity = await calculateCompanyCapacity(companyId, capabilityType);
  
  if (!capacity.canAcceptNewOrder) {
    return {
      canAccept: false,
      reason: 'Company is near or at full capacity',
      capacity
    };
  }

  if (requiredQuantity > capacity.availableCapacity) {
    return {
      canAccept: false,
      reason: 'Required quantity exceeds available capacity',
      capacity
    };
  }

  return {
    canAccept: true,
    capacity
  };
};

const updateCompanyOrderStats = async (companyId, isSupplier = true, increment = true) => {
  const updateField = isSupplier ? 'totalOrdersReceived' : 'totalOrdersCompleted';
  const updateValue = increment ? 1 : -1;

  await Company.findByIdAndUpdate(
    companyId,
    { $inc: { [updateField]: updateValue } },
    { new: true }
  );
};

const getCapacityWarnings = async () => {
  const companies = await Company.find({ status: 'active' });
  const warnings = [];

  for (const company of companies) {
    for (const capability of company.capabilities) {
      const capacity = await calculateCompanyCapacity(company._id, capability.type);
      if (capacity.isNearCapacity) {
        warnings.push({
          companyId: company._id,
          companyName: company.name,
          capabilityType: capability.type,
          utilizationRate: capacity.utilizationRate.toFixed(2),
          availableCapacity: capacity.availableCapacity,
          severity: capacity.utilizationRate >= 95 ? 'critical' : 'warning'
        });
      }
    }
  }

  return warnings;
};

const filterCompaniesByCapacity = async (companies, capabilityType, requiredQuantity) => {
  const eligibleCompanies = [];

  for (const company of companies) {
    try {
      const check = await checkCapacityBeforeOrder(company._id, capabilityType, requiredQuantity);
      if (check.canAccept) {
        eligibleCompanies.push({
          ...company.toObject(),
          capacityInfo: check.capacity
        });
      }
    } catch (error) {
      console.warn(`Error checking capacity for company ${company._id}:`, error.message);
    }
  }

  return eligibleCompanies;
};

module.exports = {
  calculateCompanyCapacity,
  checkCapacityBeforeOrder,
  updateCompanyOrderStats,
  getCapacityWarnings,
  filterCompaniesByCapacity,
  CAPACITY_THRESHOLD
};
