const { Schema, createModel } = require("../config/localDb");

const collaborationIntentSchema = new Schema(
  {
    requirementId: { type: String, required: true },
    fromCompanyId: { type: String, required: true },
    toCompanyId: { type: String, required: true },
    message: String,
    proposedQuantity: { type: Number, required: true, min: 1 },
    proposedUnit: { type: String, required: true },
    proposedDeliveryCycle: { type: Number, required: true },
    proposedPrice: { type: Number, min: 0 },
    capabilityType: String,
    status: { type: String, default: "pending" },
    responseMessage: String,
    expiresAt: { type: Date, required: true },
    matchedScore: { type: Number, min: 0, max: 100 },
  },
  {
    timestamps: true,
  },
);

module.exports = createModel("CollaborationIntent", collaborationIntentSchema);
