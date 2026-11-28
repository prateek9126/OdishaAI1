const express = require('express');
const assistanceController = require('../controllers/assistanceController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.post('/events', assistanceController.recordEvent);
router.get('/events', assistanceController.getEvents);
router.post('/feedback', assistanceController.submitFeedback);
router.get('/profile', assistanceController.getProfileSummary);
router.post('/query', assistanceController.queryAssistance);

module.exports = router;
