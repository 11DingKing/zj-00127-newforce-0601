const Company = require('../models/Company');
const { calculateCompanyCapacity, getCapacityWarnings } = require('../services/capacityService');
const { getCompanyPerformance } = require('../services/analyticsService');
const { CORE_CAPABILITIES } = require('../config/constants');

const createCompany = async (req, res) => {
  try {
    const { name, shortName, industry, description, contactPerson, contactPhone, email, address, capabilities } = req.body;

    const existingCompany = await Company.findOne({ name });
    if (existingCompany) {
      return res.status(400).json({ message: 'Company with this name already exists' });
    }

    const invalidCapabilities = capabilities.filter(cap => !CORE_CAPABILITIES.includes(cap.type));
    if (invalidCapabilities.length > 0) {
      return res.status(400).json({ 
        message: 'Invalid capability types', 
        invalid: invalidCapabilities.map(c => c.type),
        validTypes: CORE_CAPABILITIES 
      });
    }

    const company = new Company({
      name,
      shortName,
      industry,
      description,
      contactPerson,
      contactPhone,
      email,
      address,
      capabilities
    });

    await company.save();
    res.status(201).json({ message: 'Company created successfully', company });
  } catch (error) {
    res.status(500).json({ message: 'Error creating company', error: error.message });
  }
};

const getAllCompanies = async (req, res) => {
  try {
    const { capabilityType, status, page = 1, limit = 20 } = req.query;
    
    const query = {};
    if (capabilityType) {
      query['capabilities.type'] = capabilityType;
    }
    if (status) {
      query.status = status;
    }

    const companies = await Company.find(query)
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await Company.countDocuments(query);

    res.json({
      companies,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching companies', error: error.message });
  }
};

const getCompanyById = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    const capacityDetails = [];
    for (const cap of company.capabilities) {
      const capacity = await calculateCompanyCapacity(company._id, cap.type);
      capacityDetails.push(capacity);
    }

    const performance = await getCompanyPerformance(company._id);

    res.json({
      company,
      capacityDetails,
      performance
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching company', error: error.message });
  }
};

const updateCompany = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    if (updateData.capabilities) {
      const invalidCapabilities = updateData.capabilities.filter(cap => !CORE_CAPABILITIES.includes(cap.type));
      if (invalidCapabilities.length > 0) {
        return res.status(400).json({ 
          message: 'Invalid capability types', 
          invalid: invalidCapabilities.map(c => c.type),
          validTypes: CORE_CAPABILITIES 
        });
      }
    }

    const company = await Company.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    );

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    res.json({ message: 'Company updated successfully', company });
  } catch (error) {
    res.status(500).json({ message: 'Error updating company', error: error.message });
  }
};

const updateCompanyCapabilities = async (req, res) => {
  try {
    const { id } = req.params;
    const { capabilities } = req.body;

    const invalidCapabilities = capabilities.filter(cap => !CORE_CAPABILITIES.includes(cap.type));
    if (invalidCapabilities.length > 0) {
      return res.status(400).json({ 
        message: 'Invalid capability types', 
        invalid: invalidCapabilities.map(c => c.type),
        validTypes: CORE_CAPABILITIES 
      });
    }

    const company = await Company.findByIdAndUpdate(
      id,
      { capabilities },
      { new: true, runValidators: true }
    );

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    res.json({ message: 'Company capabilities updated successfully', company });
  } catch (error) {
    res.status(500).json({ message: 'Error updating company capabilities', error: error.message });
  }
};

const getCompanyCapacity = async (req, res) => {
  try {
    const { id, capabilityType } = req.params;
    
    const capacity = await calculateCompanyCapacity(id, capabilityType);
    res.json({ capacity });
  } catch (error) {
    res.status(500).json({ message: 'Error calculating capacity', error: error.message });
  }
};

const getAllCapacityWarnings = async (req, res) => {
  try {
    const warnings = await getCapacityWarnings();
    res.json({ warnings });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching capacity warnings', error: error.message });
  }
};

const deleteCompany = async (req, res) => {
  try {
    const { id } = req.params;
    
    const company = await Company.findByIdAndUpdate(
      id,
      { status: 'inactive' },
      { new: true }
    );

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    res.json({ message: 'Company deactivated successfully', company });
  } catch (error) {
    res.status(500).json({ message: 'Error deactivating company', error: error.message });
  }
};

module.exports = {
  createCompany,
  getAllCompanies,
  getCompanyById,
  updateCompany,
  updateCompanyCapabilities,
  getCompanyCapacity,
  getAllCapacityWarnings,
  deleteCompany
};
