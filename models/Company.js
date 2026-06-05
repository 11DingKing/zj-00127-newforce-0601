const mongoose = require('mongoose');
const { CORE_CAPABILITIES } = require('../config/constants');

const capabilitySchema = new mongoose.Schema({
  type: {
    type: String,
    enum: CORE_CAPABILITIES,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  capacity: {
    type: Number,
    required: true,
    min: 0
  },
  unit: {
    type: String,
    required: true
  }
});

const companySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true
  },
  shortName: {
    type: String,
    required: true
  },
  industry: {
    type: String,
    required: true
  },
  description: String,
  contactPerson: {
    type: String,
    required: true
  },
  contactPhone: {
    type: String,
    required: true
  },
  email: String,
  address: String,
  capabilities: [capabilitySchema],
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  },
  totalOrdersReceived: {
    type: Number,
    default: 0
  },
  totalOrdersCompleted: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

companySchema.virtual('utilizationRate').get(function() {
  const totalCapacity = this.capabilities.reduce((sum, cap) => sum + cap.capacity, 0);
  if (totalCapacity === 0) return 0;
  return (this.totalOrdersReceived / totalCapacity) * 100;
});

companySchema.index({ 'capabilities.type': 1 });
companySchema.index({ status: 1 });

module.exports = mongoose.model('Company', companySchema);
