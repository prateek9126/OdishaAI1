const express = require('express');
const uncertaintyController = require('../controllers/uncertaintyController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/review', uncertaintyController.getReviewQueue);
router.post('/check', uncertaintyController.checkAmbiguity);
router.post('/:id/resolve', uncertaintyController.resolveUncertainty);

module.exports = router;
