const express = require('express');
const voiceObjectLocationController = require('../controllers/voiceObjectLocationController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

// Section 8 Requested Endpoints:
router.post('/store', voiceObjectLocationController.confirmSave);
router.post('/query', voiceObjectLocationController.queryLocation);
router.get('/history', voiceObjectLocationController.getLocationHistory);
router.get('/latest', voiceObjectLocationController.getLatestLocations);
router.post('/interpret', voiceObjectLocationController.interpretVoice);
router.put('/location/:id', voiceObjectLocationController.updateLocationById);
router.post('/correct', voiceObjectLocationController.correctLocation);

module.exports = router;
