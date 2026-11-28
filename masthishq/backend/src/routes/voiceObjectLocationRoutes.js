const express = require('express');
const voiceObjectLocationController = require('../controllers/voiceObjectLocationController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

// Apply authentication and target patient resolution to all voice object memory endpoints
router.use(authenticate, resolveTargetPatient);

router.post('/interpret', voiceObjectLocationController.interpretVoice);
router.post('/confirm-save', voiceObjectLocationController.confirmSave);
router.post('/query', voiceObjectLocationController.queryLocation);
router.get('/history', voiceObjectLocationController.getLocationHistory);
router.get('/latest', voiceObjectLocationController.getLatestLocations);
router.post('/correct', voiceObjectLocationController.correctLocation);

module.exports = router;
