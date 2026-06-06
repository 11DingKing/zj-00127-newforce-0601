const { Schema, createModel } = require("../config/localDb");
const { CORE_CAPABILITIES, DEFAULT_CREDIT_SCORE, CREDIT_LEVELS, RISK_STATUS } = require("../config/constants");

const capabilitySchema = {
  type: { type: String, required: true },
  description: { type: String, required: true },
  capacity: { type: Number, required: true, min: 0 },
  unit: { type: String, required: true },
};

const companySchema = new Schema(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    industry: { type: String, required: true },
    description: String,
    contactPerson: { type: String, required: true },
    contactPhone: { type: String, required: true },
    email: String,
    address: String,
    capabilities: [capabilitySchema],
    status: { type: String, default: "active" },
    totalOrdersReceived: { type: Number, default: 0 },
    totalOrdersCompleted: { type: Number, default: 0 },
    creditScore: { type: Number, default: DEFAULT_CREDIT_SCORE, min: 0, max: 100 },
    creditLevel: { type: String, enum: CREDIT_LEVELS, default: "good" },
    riskStatus: { type: String, enum: RISK_STATUS, default: "normal" },
    totalEvaluations: { type: Number, default: 0 },
    totalAnomalies: { type: Number, default: 0 },
    canAcceptNewOrders: { type: Boolean, default: true },
    placedOnObservationAt: Date,
    suspendedAt: Date,
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

companySchema.virtual("utilizationRate").get(function () {
  const totalCapacity = (this.capabilities || []).reduce(
    (sum, cap) => sum + cap.capacity,
    0,
  );
  if (totalCapacity === 0) return 0;
  return (this.totalOrdersReceived / totalCapacity) * 100;
});

companySchema.virtual("completionRate").get(function () {
  if (this.totalOrdersReceived === 0) return 100;
  return (this.totalOrdersCompleted / this.totalOrdersReceived) * 100;
});

module.exports = createModel("Company", companySchema);
