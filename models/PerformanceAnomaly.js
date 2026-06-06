const { Schema, createModel } = require("../config/localDb");
const {
  ANOMALY_TYPES,
  ANOMALY_SEVERITY,
  ORDER_STAGES,
} = require("../config/constants");

const performanceAnomalySchema = new Schema(
  {
    orderId: { type: String, required: true },
    companyId: { type: String, required: true },
    anomalyType: { type: String, required: true, enum: ANOMALY_TYPES },
    severity: { type: String, required: true, enum: ANOMALY_SEVERITY, default: "minor" },
    stage: { type: String, enum: ORDER_STAGES },
    description: { type: String, required: true },
    evidence: [String],
    detectedAt: { type: Date, default: Date.now },
    detectedBy: { type: String, default: "system" },
    impactOnCredit: { type: Number, default: 0 },
    isResolved: { type: Boolean, default: false },
    resolvedAt: Date,
    resolvedBy: String,
    resolutionNote: String,
    relatedBatchNumber: String,
    relatedPrototypeNumber: String,
  },
  {
    timestamps: true,
  },
);

module.exports = createModel("PerformanceAnomaly", performanceAnomalySchema);
