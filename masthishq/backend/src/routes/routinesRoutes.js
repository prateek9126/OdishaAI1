const express = require('express');
const routinesController = require('../controllers/routinesController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', routinesController.getAll);
router.post('/', routinesController.create);
router.get('/history', routinesController.getHistory);
router.get('/:id', routinesController.getOne);
router.put('/:id', routinesController.update);
router.delete('/:id', routinesController.delete);
router.post('/:id/complete', routinesController.markComplete);
router.post('/:id/toggle-today', routinesController.toggleToday);

module.exports = router;
