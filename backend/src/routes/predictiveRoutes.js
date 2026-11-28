const express = require('express');
const predictiveController = require('../controllers/predictiveController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/assistance', predictiveController.getSuggestions);
router.get('/preferences', predictiveController.getPreferences);
router.put('/preferences', predictiveController.updatePreferences);
router.post('/:id/dismiss', predictiveController.dismissSuggestion);
router.post('/:id/accept', predictiveController.acceptSuggestion);

module.exports = router;
