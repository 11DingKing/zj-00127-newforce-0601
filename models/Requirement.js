const { Schema, createModel } = require("../config/localDb");
const { CORE_CAPABILITIES } = require("../config/constants");

const requirementSchema = new Schema(
  {
    companyId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    capabilityNeeded: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true },
    specifications: [String],
    deliveryDate: { type: Date, required: true },
    budget: { type: Number, min: 0 },
    status: { type: String, default: "open" },
    matchedOrders: [String],
    priority: { type: String, default: "medium" },
    tags: [String],
  },
  {
    timestamps: true,
  },
);

module.exports = createModel("Requirement", requirementSchema);
