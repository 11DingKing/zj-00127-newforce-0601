const express = require('express');
const router = express.Router();
const requirementController = require('../controllers/requirementController');

router.post('/', requirementController.createRequirement);
router.get('/', requirementController.getAllRequirements);
router.get('/:id', requirementController.getRequirementById);
router.put('/:id', requirementController.updateRequirement);
router.get('/:id/matches', requirementController.getRequirementMatches);
router.post('/:id/cancel', requirementController.cancelRequirement);

module.exports = router;
