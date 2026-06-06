const Company = require("../../models/Company");
const CollaborationOrder = require("../../models/CollaborationOrder");
const { CAPACITY_THRESHOLD } = require("../../config/constants");

const toStr = (v) => (v == null ? null : String(v));

const OCCUPYING_STAGES = [
  "negotiation",
  "prototyping",
  "mass_production",
  "delivery",
];

class CapacityLedger {
  constructor() {
    this.ledger = new Map();
  }

  _key(companyId, capabilityType) {
    return `${toStr(companyId)}:${capabilityType}`;
  }

  async _loadToLedger(companyId, capabilityType) {
    const cid = toStr(companyId);
    const company = await Company.findById(cid);
    if (!company) {
      throw new Error("Company not found");
    }

    const capability = (company.capabilities || []).find(
      (c) => c.type === capabilityType,
    );
    if (!capability) {
      throw new Error("Company does not have this capability");
    }

    const allOrders = await CollaborationOrder.find({});
    const activeOrders = allOrders.filter(
      (o) =>
        toStr(o.supplierCompanyId) === cid &&
        o.capabilityType === capabilityType &&
        o.currentStage &&
        OCCUPYING_STAGES.includes(o.currentStage),
    );

    const committedCapacity = activeOrders.reduce(
      (sum, order) => sum + (order.totalQuantity || 0),
      0,
    );

    const entry = {
      totalCapacity: capability.capacity,
      committedCapacity,
      unit: capability.unit,
      occupancyMap: new Map(),
      lastRefresh: Date.now(),
    };

    activeOrders.forEach((order) => {
      entry.occupancyMap.set(toStr(order._id), order.totalQuantity || 0);
    });

    this.ledger.set(this._key(cid, capabilityType), entry);
    return entry;
  }

  async _getEntry(companyId, capabilityType) {
    const key = this._key(companyId, capabilityType);
    let entry = this.ledger.get(key);
    if (!entry) {
      entry = await this._loadToLedger(companyId, capabilityType);
    }
    return entry;
  }

  async refresh(companyId, capabilityType) {
    this.ledger.delete(this._key(companyId, capabilityType));
    return await this._getEntry(companyId, capabilityType);
  }

  async getCapacity(companyId, capabilityType) {
    const entry = await this._getEntry(companyId, capabilityType);
    const availableCapacity = entry.totalCapacity - entry.committedCapacity;
    const utilizationRate =
      entry.totalCapacity > 0
        ? (entry.committedCapacity / entry.totalCapacity) * 100
        : 0;

    return {
      totalCapacity: entry.totalCapacity,
      committedCapacity: entry.committedCapacity,
      availableCapacity,
      utilizationRate,
      unit: entry.unit,
      isNearCapacity:
        entry.totalCapacity > 0 &&
        entry.committedCapacity / entry.totalCapacity >= CAPACITY_THRESHOLD,
      canAcceptNewOrder:
        entry.totalCapacity > 0 &&
        entry.committedCapacity / entry.totalCapacity < CAPACITY_THRESHOLD,
    };
  }

  async canAccept(companyId, capabilityType, requiredQuantity) {
    const capacity = await this.getCapacity(companyId, capabilityType);

    if (!capacity.canAcceptNewOrder) {
      return {
        canAccept: false,
        reason: "Company is near or at full capacity",
        capacity,
      };
    }

    if (requiredQuantity > capacity.availableCapacity) {
      return {
        canAccept: false,
        reason: "Required quantity exceeds available capacity",
        capacity,
      };
    }

    return {
      canAccept: true,
      capacity,
    };
  }

  async occupy(orderId, companyId, capabilityType, quantity) {
    const entry = await this._getEntry(companyId, capabilityType);
    const oid = toStr(orderId);

    if (entry.occupancyMap.has(oid)) {
      const prevQty = entry.occupancyMap.get(oid);
      entry.committedCapacity -= prevQty;
    }

    entry.occupancyMap.set(oid, quantity);
    entry.committedCapacity += quantity;

    return await this.getCapacity(companyId, capabilityType);
  }

  async release(orderId, companyId, capabilityType) {
    const key = this._key(companyId, capabilityType);
    const entry = this.ledger.get(key);
    if (!entry) {
      return null;
    }

    const oid = toStr(orderId);
    if (entry.occupancyMap.has(oid)) {
      const qty = entry.occupancyMap.get(oid);
      entry.occupancyMap.delete(oid);
      entry.committedCapacity = Math.max(0, entry.committedCapacity - qty);
    }

    return await this.getCapacity(companyId, capabilityType);
  }

  async transfer(
    orderId,
    companyId,
    capabilityType,
    fromStage,
    toStage,
    quantity,
  ) {
    const fromOccupies = OCCUPYING_STAGES.includes(fromStage);
    const toOccupies = OCCUPYING_STAGES.includes(toStage);

    if (!fromOccupies && toOccupies) {
      return await this.occupy(orderId, companyId, capabilityType, quantity);
    }

    if (fromOccupies && !toOccupies) {
      return await this.release(orderId, companyId, capabilityType);
    }

    return await this.getCapacity(companyId, capabilityType);
  }

  async filterCompanies(companies, capabilityType, requiredQuantity) {
    const eligible = [];
    for (const company of companies) {
      try {
        const check = await this.canAccept(
          company._id,
          capabilityType,
          requiredQuantity,
        );
        if (check.canAccept) {
          const obj = company.toObject ? company.toObject() : { ...company };
          eligible.push({
            ...obj,
            capacityInfo: check.capacity,
          });
        }
      } catch (error) {
        console.warn(
          `Error checking capacity for company ${company._id}:`,
          error.message,
        );
      }
    }
    return eligible;
  }

  async getWarnings() {
    const companies = await Company.find({ status: "active" });
    const warnings = [];

    for (const company of companies) {
      for (const capability of company.capabilities || []) {
        const capacity = await this.getCapacity(company._id, capability.type);
        if (capacity.isNearCapacity) {
          warnings.push({
            companyId: toStr(company._id),
            companyName: company.name,
            capabilityType: capability.type,
            utilizationRate: capacity.utilizationRate.toFixed(2),
            availableCapacity: capacity.availableCapacity,
            severity: capacity.utilizationRate >= 95 ? "critical" : "warning",
          });
        }
      }
    }

    return warnings;
  }
}

const capacityLedger = new CapacityLedger();

module.exports = capacityLedger;
module.exports.CapacityLedger = CapacityLedger;
