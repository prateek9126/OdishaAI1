const express = require('express');
const notificationsController = require('../controllers/notificationsController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', notificationsController.getAll);
router.post('/', notificationsController.create);
router.post('/read-all', notificationsController.markAllRead);
router.post('/:id/read', notificationsController.markRead);
router.post('/:id/dismiss', notificationsController.dismiss);
router.delete('/:id', notificationsController.delete);

module.exports = router;
