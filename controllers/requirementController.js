const Requirement = require('../models/Requirement');
const Company = require('../models/Company');
const { getMatchRecommendations, findMatchingRequirements } = require('../services/matchingService');
const { CORE_CAPABILITIES } = require('../config/constants');

const createRequirement = async (req, res) => {
  try {
    const { 
      companyId, title, description, capabilityNeeded, 
      quantity, unit, specifications, deliveryDate, budget, priority, tags 
    } = req.body;

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    if (!CORE_CAPABILITIES.includes(capabilityNeeded)) {
      return res.status(400).json({ 
        message: 'Invalid capability type', 
        validTypes: CORE_CAPABILITIES 
      });
    }

    const requirement = new Requirement({
      companyId,
      title,
      description,
      capabilityNeeded,
      quantity,
      unit,
      specifications: specifications || [],
      deliveryDate,
      budget,
      priority,
      tags: tags || []
    });

    await requirement.save();

    const recommendations = await getMatchRecommendations(requirement._id);

    res.status(201).json({ 
      message: 'Requirement created successfully', 
      requirement,
      recommendedSuppliers: recommendations
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating requirement', error: error.message });
  }
};

const getAllRequirements = async (req, res) => {
  try {
    const { capabilityNeeded, status, companyId, priority, page = 1, limit = 20 } = req.query;
    
    const query = {};
    if (capabilityNeeded) query.capabilityNeeded = capabilityNeeded;
    if (status) query.status = status;
    if (companyId) query.companyId = companyId;
    if (priority) query.priority = priority;

    const requirements = await Requirement.find(query)
      .populate('companyId', 'name shortName contactPerson contactPhone')
      .populate('matchedOrders', 'orderNumber currentStage status')
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await Requirement.countDocuments(query);

    res.json({
      requirements,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching requirements', error: error.message });
  }
};

const getRequirementById = async (req, res) => {
  try {
    const requirement = await Requirement.findById(req.params.id)
      .populate('companyId', 'name shortName contactPerson contactPhone')
      .populate('matchedOrders', 'orderNumber currentStage status supplierCompanyId')
      .populate({
        path: 'matchedOrders',
        populate: {
          path: 'supplierCompanyId',
          select: 'name shortName'
        }
      });

    if (!requirement) {
      return res.status(404).json({ message: 'Requirement not found' });
    }

    const recommendations = await getMatchRecommendations(requirement._id);

    res.json({ requirement, recommendedSuppliers: recommendations });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching requirement', error: error.message });
  }
};

const updateRequirement = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    if (updateData.capabilityNeeded && !CORE_CAPABILITIES.includes(updateData.capabilityNeeded)) {
      return res.status(400).json({ 
        message: 'Invalid capability type', 
        validTypes: CORE_CAPABILITIES 
      });
    }

    const requirement = await Requirement.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate('companyId', 'name shortName');

    if (!requirement) {
      return res.status(404).json({ message: 'Requirement not found' });
    }

    res.json({ message: 'Requirement updated successfully', requirement });
  } catch (error) {
    res.status(500).json({ message: 'Error updating requirement', error: error.message });
  }
};

const getRequirementMatches = async (req, res) => {
  try {
    const { id } = req.params;
    const { limit = 5 } = req.query;

    const recommendations = await getMatchRecommendations(id);

    res.json({ 
      requirementId: id,
      matchCount: recommendations.length,
      matches: recommendations
    });
  } catch (error) {
    res.status(500).json({ message: 'Error getting matches', error: error.message });
  }
};

const getCompanyMatchingRequirements = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { limit = 10 } = req.query;

    const requirements = await findMatchingRequirements(companyId, Number(limit));

    res.json({
      companyId,
      matchCount: requirements.length,
      requirements
    });
  } catch (error) {
    res.status(500).json({ message: 'Error getting matching requirements', error: error.message });
  }
};

const cancelRequirement = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const requirement = await Requirement.findByIdAndUpdate(
      id,
      { status: 'cancelled', cancellationReason: reason },
      { new: true }
    );

    if (!requirement) {
      return res.status(404).json({ message: 'Requirement not found' });
    }

    res.json({ message: 'Requirement cancelled successfully', requirement });
  } catch (error) {
    res.status(500).json({ message: 'Error cancelling requirement', error: error.message });
  }
};

module.exports = {
  createRequirement,
  getAllRequirements,
  getRequirementById,
  updateRequirement,
  getRequirementMatches,
  getCompanyMatchingRequirements,
  cancelRequirement
};
