const express = require('express');
const router = express.Router();
const requirementController = require('../controllers/requirementController');
const intentController = require('../controllers/intentController');
const orderController = require('../controllers/orderController');

router.get('/:companyId/matching-requirements', requirementController.getCompanyMatchingRequirements);
router.get('/:companyId/intents', intentController.getCompanyIntents);
router.get('/:companyId/orders', orderController.getCompanyOrders);

module.exports = router;
