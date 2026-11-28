const express = require('express');
const objectsController = require('../controllers/objectsController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', objectsController.getObjects);
router.post('/', objectsController.createObject);
router.get('/:id', objectsController.getObjectById);
router.put('/:id', objectsController.updateObject);
router.delete('/:id', objectsController.deleteObject);
router.get('/:id/history', objectsController.getObjectHistory);
router.post('/:id/history', objectsController.recordHistory);

module.exports = router;
