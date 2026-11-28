const express = require('express');
const environmentController = require('../controllers/environmentController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.post('/analyze', environmentController.analyze);
router.get('/history', environmentController.getHistory);

module.exports = router;
