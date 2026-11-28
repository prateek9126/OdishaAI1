const express = require('express');
const dailyAssistanceController = require('../controllers/dailyAssistanceController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/overview', dailyAssistanceController.getOverview);
router.get('/upcoming', dailyAssistanceController.getUpcoming);
router.post('/preferences', dailyAssistanceController.updatePreferences);
router.post('/query', dailyAssistanceController.queryContextual);

module.exports = router;
