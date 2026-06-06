const { Schema, createModel } = require("../config/localDb");
const {
  EVALUATION_DIMENSIONS,
  EVALUATION_MIN_SCORE,
  EVALUATION_MAX_SCORE,
} = require("../config/constants");

const dimensionScoreSchema = {
  dimension: { type: String, required: true, enum: EVALUATION_DIMENSIONS },
  score: {
    type: Number,
    required: true,
    min: EVALUATION_MIN_SCORE,
    max: EVALUATION_MAX_SCORE,
  },
  comment: String,
};

const collaborationEvaluationSchema = new Schema(
  {
    orderId: { type: String, required: true },
    evaluatorCompanyId: { type: String, required: true },
    evaluatedCompanyId: { type: String, required: true },
    role: { type: String, required: true, enum: ["buyer", "supplier"] },
    dimensionScores: [dimensionScoreSchema],
    overallScore: {
      type: Number,
      min: EVALUATION_MIN_SCORE,
      max: EVALUATION_MAX_SCORE,
    },
    comment: String,
    tags: [String],
    isAnonymous: { type: Boolean, default: false },
    status: { type: String, default: "published", enum: ["draft", "published", "appealed", "resolved"] },
    appealedBy: String,
    appealedAt: Date,
    appealReason: String,
    resolvedBy: String,
    resolvedAt: Date,
    resolutionNote: String,
  },
  {
    timestamps: true,
  },
);

module.exports = createModel("CollaborationEvaluation", collaborationEvaluationSchema);
