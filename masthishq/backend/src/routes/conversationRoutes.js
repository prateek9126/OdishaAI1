const express = require('express');
const conversationController = require('../controllers/conversationController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/context', conversationController.getContext);
router.post('/context', conversationController.updateContext);
router.delete('/context', conversationController.resetContext);

module.exports = router;
