const express = require('express');
const memoryConnectionsController = require('../controllers/memoryConnectionsController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/search', memoryConnectionsController.searchConnections);
router.get('/:id', memoryConnectionsController.getConnections);

module.exports = router;
