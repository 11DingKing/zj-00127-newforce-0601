const { Schema, createModel } = require("../config/localDb");
const {
  CREDIT_LEVELS,
  RISK_STATUS,
} = require("../config/constants");

const dimensionBreakdownSchema = {
  dimension: { type: String, required: true },
  avgScore: { type: Number, required: true },
  count: { type: Number, required: true },
};

const companyCreditSchema = new Schema(
  {
    companyId: { type: String, required: true, unique: true },
    creditScore: { type: Number, required: true, default: 80, min: 0, max: 100 },
    creditLevel: { type: String, enum: CREDIT_LEVELS, default: "good" },
    riskStatus: { type: String, enum: RISK_STATUS, default: "normal" },
    totalEvaluations: { type: Number, default: 0 },
    totalEvaluationsAsSupplier: { type: Number, default: 0 },
    totalEvaluationsAsBuyer: { type: Number, default: 0 },
    avgQualityScore: { type: Number, default: 0 },
    avgTimelinessScore: { type: Number, default: 0 },
    avgCooperationScore: { type: Number, default: 0 },
    dimensionBreakdown: [dimensionBreakdownSchema],
    totalAnomalies: { type: Number, default: 0 },
    unresolvedAnomalies: { type: Number, default: 0 },
    anomaliesLast30Days: { type: Number, default: 0 },
    placedOnObservationAt: Date,
    observationReason: String,
    suspendedAt: Date,
    suspensionReason: String,
    lastEvaluatedAt: Date,
    lastCreditUpdateAt: Date,
    creditHistory: [
      {
        date: { type: Date, required: true },
        score: { type: Number, required: true },
        reason: String,
        sourceType: { type: String, enum: ["evaluation", "anomaly", "adjustment"] },
        relatedId: String,
      },
    ],
  },
  {
    timestamps: true,
  },
);

module.exports = createModel("CompanyCredit", companyCreditSchema);
