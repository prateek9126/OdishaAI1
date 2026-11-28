const express = require('express');
const objectContextController = require('../controllers/objectContextController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/frequent-locations', objectContextController.getFrequentLocations);
router.get('/:id', objectContextController.getObjectContext);
router.post('/:id/correct', objectContextController.correctLocation);

module.exports = router;
