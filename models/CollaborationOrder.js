const mongoose = require('mongoose');
const { ORDER_STAGES, PROTOTYPE_RESULT, DELIVERY_STATUS } = require('../config/constants');

const prototypeRecordSchema = new mongoose.Schema({
  batchNumber: {
    type: String,
    required: true
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  quantity: {
    type: Number,
    required: true
  },
  specifications: [String],
  testReport: String,
  result: {
    type: String,
    enum: PROTOTYPE_RESULT,
    default: 'pending'
  },
  reviewMessage: String,
  reviewedAt: Date,
  reviewedBy: String
});

const deliveryBatchSchema = new mongoose.Schema({
  batchNumber: {
    type: String,
    required: true
  },
  plannedQuantity: {
    type: Number,
    required: true
  },
  actualQuantity: {
    type: Number,
    default: 0
  },
  plannedDeliveryDate: {
    type: Date,
    required: true
  },
  actualDeliveryDate: Date,
  status: {
    type: String,
    enum: DELIVERY_STATUS,
    default: 'pending'
  },
  inspectionReport: String,
  acceptanceResult: String,
  acceptedAt: Date,
  remarks: String
});

const stageHistorySchema = new mongoose.Schema({
  stage: {
    type: String,
    enum: ORDER_STAGES,
    required: true
  },
  enteredAt: {
    type: Date,
    default: Date.now
  },
  exitedAt: Date,
  remarks: String,
  operator: String
});

const collaborationOrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true,
    required: true
  },
  requirementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Requirement',
    required: true
  },
  intentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CollaborationIntent'
  },
  buyerCompanyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  supplierCompanyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: String,
  capabilityType: {
    type: String,
    required: true
  },
  totalQuantity: {
    type: Number,
    required: true,
    min: 1
  },
  unit: {
    type: String,
    required: true
  },
  totalPrice: {
    type: Number,
    min: 0
  },
  deliveryCycle: {
    type: Number,
    required: true
  },
  prototypeRequired: {
    type: Boolean,
    default: true
  },
  prototypeRecords: [prototypeRecordSchema],
  prototypeRetries: {
    type: Number,
    default: 0
  },
  maxPrototypeRetries: {
    type: Number,
    default: 3
  },
  deliveryBatches: [deliveryBatchSchema],
  totalDelivered: {
    type: Number,
    default: 0
  },
  totalAccepted: {
    type: Number,
    default: 0
  },
  currentStage: {
    type: String,
    enum: ORDER_STAGES,
    default: 'negotiation'
  },
  stageHistory: [stageHistorySchema],
  specifications: [String],
  qualityStandards: [String],
  status: {
    type: String,
    enum: ['active', 'on_hold', 'completed', 'terminated'],
    default: 'active'
  },
  terminationReason: String,
  terminatedAt: Date,
  signedByBuyer: Boolean,
  signedBySupplier: Boolean,
  signedAt: Date
}, {
  timestamps: true
});

collaborationOrderSchema.pre('save', function(next) {
  if (this.stageHistory.length === 0) {
    this.stageHistory.push({
      stage: this.currentStage,
      operator: 'system'
    });
  }
  next();
});

collaborationOrderSchema.index({ buyerCompanyId: 1, currentStage: 1 });
collaborationOrderSchema.index({ supplierCompanyId: 1, currentStage: 1 });
collaborationOrderSchema.index({ capabilityType: 1, currentStage: 1 });
collaborationOrderSchema.index({ currentStage: 1, status: 1 });
collaborationOrderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('CollaborationOrder', collaborationOrderSchema);
