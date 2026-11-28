const express = require('express');
const personalizationController = require('../controllers/personalizationController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/profile', personalizationController.getProfile);
router.put('/profile', personalizationController.updateProfile);
router.get('/preferences', personalizationController.getProfile);
router.put('/preferences', personalizationController.updateProfile);
router.get('/assistance-patterns', personalizationController.getAssistancePatterns);

module.exports = router;
