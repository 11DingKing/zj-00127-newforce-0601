const CollaborationIntent = require('../models/CollaborationIntent');
const Requirement = require('../models/Requirement');
const Company = require('../models/Company');
const { createOrderFromIntent } = require('../services/orderService');
const { checkCapacityBeforeOrder } = require('../services/capacityService');

const createIntent = async (req, res) => {
  try {
    const {
      requirementId, fromCompanyId, toCompanyId, message,
      proposedQuantity, proposedUnit, proposedDeliveryCycle, proposedPrice, capabilityType
    } = req.body;

    const [requirement, fromCompany, toCompany] = await Promise.all([
      Requirement.findById(requirementId),
      Company.findById(fromCompanyId),
      Company.findById(toCompanyId)
    ]);

    if (!requirement) return res.status(404).json({ message: 'Requirement not found' });
    if (!fromCompany) return res.status(404).json({ message: 'From company not found' });
    if (!toCompany) return res.status(404).json({ message: 'To company not found' });

    if (requirement.status !== 'open') {
      return res.status(400).json({ message: 'Requirement is not open for collaboration' });
    }

    const capacityCheck = await checkCapacityBeforeOrder(toCompanyId, capabilityType, proposedQuantity);
    if (!capacityCheck.canAccept) {
      return res.status(400).json({ 
        message: 'Cannot create intent: supplier capacity insufficient',
        capacityInfo: capacityCheck.capacity
      });
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const intent = new CollaborationIntent({
      requirementId,
      fromCompanyId,
      toCompanyId,
      message,
      proposedQuantity,
      proposedUnit,
      proposedDeliveryCycle,
      proposedPrice,
      capabilityType: capabilityType || requirement.capabilityNeeded,
      expiresAt,
      matchedScore: req.body.matchedScore
    });

    await intent.save();
    res.status(201).json({ message: 'Collaboration intent created successfully', intent });
  } catch (error) {
    res.status(500).json({ message: 'Error creating intent', error: error.message });
  }
};

const getIntents = async (req, res) => {
  try {
    const { 
      requirementId, fromCompanyId, toCompanyId, status, 
      page = 1, limit = 20 
    } = req.query;
    
    const query = {};
    if (requirementId) query.requirementId = requirementId;
    if (fromCompanyId) query.fromCompanyId = fromCompanyId;
    if (toCompanyId) query.toCompanyId = toCompanyId;
    if (status) query.status = status;

    const intents = await CollaborationIntent.find(query)
      .populate('fromCompanyId', 'name shortName contactPerson contactPhone')
      .populate('toCompanyId', 'name shortName contactPerson contactPhone')
      .populate('requirementId', 'title capabilityNeeded quantity unit')
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await CollaborationIntent.countDocuments(query);

    res.json({
      intents,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching intents', error: error.message });
  }
};

const getIntentById = async (req, res) => {
  try {
    const intent = await CollaborationIntent.findById(req.params.id)
      .populate('fromCompanyId', 'name shortName contactPerson contactPhone')
      .populate('toCompanyId', 'name shortName contactPerson contactPhone')
      .populate('requirementId');

    if (!intent) {
      return res.status(404).json({ message: 'Intent not found' });
    }

    res.json({ intent });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching intent', error: error.message });
  }
};

const respondToIntent = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, responseMessage, operator } = req.body;

    const validStatuses = ['accepted', 'rejected', 'countered'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status', validStatuses });
    }

    const intent = await CollaborationIntent.findById(id);
    if (!intent) {
      return res.status(404).json({ message: 'Intent not found' });
    }

    if (intent.status !== 'pending') {
      return res.status(400).json({ message: 'Intent has already been responded to' });
    }

    if (new Date() > intent.expiresAt) {
      intent.status = 'expired';
      await intent.save();
      return res.status(400).json({ message: 'Intent has expired' });
    }

    intent.status = status;
    intent.responseMessage = responseMessage;
    await intent.save();

    if (status === 'accepted') {
      const requirement = await Requirement.findById(intent.requirementId);
      const order = await createOrderFromIntent(intent, requirement, operator || 'system');
      res.json({ 
        message: 'Intent accepted and order created', 
        intent, 
        order 
      });
    } else {
      res.json({ message: `Intent ${status} successfully`, intent });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error responding to intent', error: error.message });
  }
};

const getCompanyIntents = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { type = 'all', status, page = 1, limit = 20 } = req.query;

    let query = {};
    if (type === 'sent') {
      query.fromCompanyId = companyId;
    } else if (type === 'received') {
      query.toCompanyId = companyId;
    } else {
      query.$or = [
        { fromCompanyId: companyId },
        { toCompanyId: companyId }
      ];
    }
    if (status) query.status = status;

    const intents = await CollaborationIntent.find(query)
      .populate('fromCompanyId', 'name shortName')
      .populate('toCompanyId', 'name shortName')
      .populate('requirementId', 'title capabilityNeeded')
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await CollaborationIntent.countDocuments(query);

    res.json({
      intents,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching company intents', error: error.message });
  }
};

module.exports = {
  createIntent,
  getIntents,
  getIntentById,
  respondToIntent,
  getCompanyIntents
};
