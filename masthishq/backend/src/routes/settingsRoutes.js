const express = require('express');
const settingsController = require('../controllers/settingsController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', settingsController.getSettings);
router.put('/', settingsController.updateSettings);
router.delete('/data', settingsController.deleteAccountAndData);

// Caregiver authorization management (Section 3 Security)
router.get('/caregivers', settingsController.getCaregivers);
router.post('/caregivers', settingsController.authorizeCaregiver);
router.delete('/caregivers/:id', settingsController.revokeCaregiver);

module.exports = router;
