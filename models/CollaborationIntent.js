const mongoose = require('mongoose');

const collaborationIntentSchema = new mongoose.Schema({
  requirementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Requirement',
    required: true
  },
  fromCompanyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  toCompanyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  message: String,
  proposedQuantity: {
    type: Number,
    required: true,
    min: 1
  },
  proposedUnit: {
    type: String,
    required: true
  },
  proposedDeliveryCycle: {
    type: Number,
    required: true
  },
  proposedPrice: {
    type: Number,
    min: 0
  },
  capabilityType: String,
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'countered', 'expired'],
    default: 'pending'
  },
  responseMessage: String,
  expiresAt: {
    type: Date,
    required: true
  },
  matchedScore: {
    type: Number,
    min: 0,
    max: 100
  }
}, {
  timestamps: true
});

collaborationIntentSchema.index({ requirementId: 1, status: 1 });
collaborationIntentSchema.index({ fromCompanyId: 1, status: 1 });
collaborationIntentSchema.index({ toCompanyId: 1, status: 1 });
collaborationIntentSchema.index({ expiresAt: 1 });

module.exports = mongoose.model('CollaborationIntent', collaborationIntentSchema);
