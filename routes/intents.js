const express = require('express');
const router = express.Router();
const intentController = require('../controllers/intentController');

router.post('/', intentController.createIntent);
router.get('/', intentController.getIntents);
router.get('/:id', intentController.getIntentById);
router.post('/:id/respond', intentController.respondToIntent);

module.exports = router;
