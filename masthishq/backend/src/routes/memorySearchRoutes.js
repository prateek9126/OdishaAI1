const express = require('express');
const memorySearchController = require('../controllers/memorySearchController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.post('/query', memorySearchController.search);
router.get('/query', memorySearchController.search);

module.exports = router;
