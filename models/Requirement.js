const mongoose = require('mongoose');
const { CORE_CAPABILITIES } = require('../config/constants');

const requirementSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  capabilityNeeded: {
    type: String,
    enum: CORE_CAPABILITIES,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  unit: {
    type: String,
    required: true
  },
  specifications: [String],
  deliveryDate: {
    type: Date,
    required: true
  },
  budget: {
    type: Number,
    min: 0
  },
  status: {
    type: String,
    enum: ['open', 'matched', 'in_progress', 'completed', 'cancelled'],
    default: 'open'
  },
  matchedOrders: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CollaborationOrder'
  }],
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  tags: [String]
}, {
  timestamps: true
});

requirementSchema.index({ capabilityNeeded: 1, status: 1 });
requirementSchema.index({ companyId: 1, status: 1 });
requirementSchema.index({ deliveryDate: 1 });

module.exports = mongoose.model('Requirement', requirementSchema);
