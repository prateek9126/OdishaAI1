const express = require('express');
const router = express.Router();
const familyMeetingsController = require('../controllers/familyMeetingsController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

// All family meeting routes require authentication and target patient resolution
router.use(authenticate);
router.use(resolveTargetPatient);

router.get('/', familyMeetingsController.getMeetings);
router.post('/', familyMeetingsController.createMeeting);
router.get('/:id', familyMeetingsController.getMeeting);
router.put('/:id', familyMeetingsController.updateMeeting);
router.delete('/:id', familyMeetingsController.deleteMeeting);

module.exports = router;
