const express = require('express');
const memoriesController = require('../controllers/memoriesController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/search', memoriesController.searchMemories);
router.post('/upload', memoriesController.uploadMediaMemory);
router.get('/discovery', memoriesController.getDiscovery);
router.get('/conflicts', memoriesController.getConflicts);
router.get('/duplicates', memoriesController.getDuplicates);
router.post('/conflicts/:id/resolve', memoriesController.resolveConflict);
router.get('/:id/audit-history', memoriesController.getAuditHistory);
router.get('/', memoriesController.getMemories);
router.post('/', memoriesController.createMemory);
router.get('/:id', memoriesController.getMemoryById);
router.put('/:id', memoriesController.updateMemory);
router.delete('/:id', memoriesController.deleteMemory);

module.exports = router;
