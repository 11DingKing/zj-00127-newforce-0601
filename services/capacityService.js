const { collaborationFacade } = require("./collaboration");
const { CAPACITY_THRESHOLD } = require("../config/constants");

const calculateCompanyCapacity = async (companyId, capabilityType) => {
  return await collaborationFacade.getCompanyCapacity(
    companyId,
    capabilityType,
  );
};

const checkCapacityBeforeOrder = async (
  companyId,
  capabilityType,
  requiredQuantity,
) => {
  return await collaborationFacade.checkCanAcceptOrder(
    companyId,
    capabilityType,
    requiredQuantity,
  );
};

const updateCompanyOrderStats = async (
  companyId,
  isSupplier = true,
  increment = true,
) => {
  return await collaborationFacade._updateCompanyOrderStats(
    companyId,
    isSupplier,
    increment,
  );
};

const getCapacityWarnings = async () => {
  return await collaborationFacade.getCapacityWarnings();
};

const filterCompaniesByCapacity = async (
  companies,
  capabilityType,
  requiredQuantity,
) => {
  return await collaborationFacade.capacity.filterCompanies(
    companies,
    capabilityType,
    requiredQuantity,
  );
};

module.exports = {
  calculateCompanyCapacity,
  checkCapacityBeforeOrder,
  updateCompanyOrderStats,
  getCapacityWarnings,
  filterCompaniesByCapacity,
  CAPACITY_THRESHOLD,
};
