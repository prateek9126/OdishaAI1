const express = require('express');
const caregiverController = require('../controllers/caregiverController');
const { authenticate, requireRole, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('caregiver', 'admin'));

router.get('/dashboard', resolveTargetPatient, caregiverController.getDashboard);
router.get('/patient/:id', caregiverController.getPatientDetails);
router.get('/activity', resolveTargetPatient, caregiverController.getActivity);
router.get('/contributions', resolveTargetPatient, caregiverController.getContributions);
router.get('/verification-queue', resolveTargetPatient, caregiverController.getVerificationQueue);
router.get('/insights', resolveTargetPatient, caregiverController.getInsights);
router.post('/permissions', caregiverController.managePermissions);
router.get('/audit-history', resolveTargetPatient, caregiverController.getAuditHistory);

module.exports = router;
