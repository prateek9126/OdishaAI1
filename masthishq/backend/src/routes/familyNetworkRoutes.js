const express = require('express');
const familyNetworkController = require('../controllers/familyNetworkController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', familyNetworkController.getNetwork);
router.get('/:personId/memories', familyNetworkController.getPersonMemories);

module.exports = router;
