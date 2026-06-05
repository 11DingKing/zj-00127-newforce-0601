const { Schema, createModel } = require("../config/localDb");
const {
  ORDER_STAGES,
  PROTOTYPE_RESULT,
  DELIVERY_STATUS,
} = require("../config/constants");

const prototypeRecordSchema = {
  batchNumber: { type: String, required: true },
  submittedAt: { type: Date, default: Date.now },
  quantity: { type: Number, required: true },
  specifications: [String],
  testReport: String,
  result: { type: String, default: "pending" },
  reviewMessage: String,
  reviewedAt: Date,
  reviewedBy: String,
};

const deliveryBatchSchema = {
  batchNumber: { type: String, required: true },
  plannedQuantity: { type: Number, required: true },
  actualQuantity: { type: Number, default: 0 },
  plannedDeliveryDate: { type: Date, required: true },
  actualDeliveryDate: Date,
  status: { type: String, default: "pending" },
  inspectionReport: String,
  acceptanceResult: String,
  acceptedAt: Date,
  remarks: String,
};

const stageHistorySchema = {
  stage: { type: String, required: true },
  enteredAt: { type: Date, default: Date.now },
  exitedAt: Date,
  remarks: String,
  operator: String,
};

const collaborationOrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true },
    requirementId: { type: String, required: true },
    intentId: String,
    buyerCompanyId: { type: String, required: true },
    supplierCompanyId: { type: String, required: true },
    title: { type: String, required: true },
    description: String,
    capabilityType: { type: String, required: true },
    totalQuantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true },
    totalPrice: { type: Number, min: 0 },
    deliveryCycle: { type: Number, required: true },
    prototypeRequired: { type: Boolean, default: true },
    prototypeRecords: [prototypeRecordSchema],
    prototypeRetries: { type: Number, default: 0 },
    maxPrototypeRetries: { type: Number, default: 3 },
    deliveryBatches: [deliveryBatchSchema],
    totalDelivered: { type: Number, default: 0 },
    totalAccepted: { type: Number, default: 0 },
    currentStage: { type: String, default: "negotiation" },
    stageHistory: [stageHistorySchema],
    specifications: [String],
    qualityStandards: [String],
    status: { type: String, default: "active" },
    terminationReason: String,
    terminatedAt: Date,
    signedByBuyer: Boolean,
    signedBySupplier: Boolean,
    signedAt: Date,
  },
  {
    timestamps: true,
  },
);

collaborationOrderSchema.pre("save", function (next) {
  if (!this.stageHistory || this.stageHistory.length === 0) {
    this.stageHistory = [
      {
        stage: this.currentStage || "negotiation",
        operator: "system",
      },
    ];
  }
  next && next();
});

module.exports = createModel("CollaborationOrder", collaborationOrderSchema);
