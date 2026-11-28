const express = require('express');
const intelligentTimelineController = require('../controllers/intelligentTimelineController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', intelligentTimelineController.getTimeline);
router.get('/recovery', intelligentTimelineController.getRecovery);
router.post('/recovery/log-autonomy', intelligentTimelineController.logAutonomy);
router.get('/:eventId', intelligentTimelineController.getEventDetail);

module.exports = router;
