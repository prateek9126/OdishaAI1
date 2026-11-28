const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/summary', dashboardController.getSummary);
router.get('/recent-activity', dashboardController.getRecentActivity);

module.exports = router;
