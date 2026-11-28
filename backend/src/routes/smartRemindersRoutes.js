const express = require('express');
const smartRemindersController = require('../controllers/smartRemindersController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', smartRemindersController.getAll);
router.post('/', smartRemindersController.create);
router.get('/:id', smartRemindersController.getOne);
router.put('/:id', smartRemindersController.update);
router.delete('/:id', smartRemindersController.delete);
router.post('/:id/dismiss', smartRemindersController.dismiss);

module.exports = router;
