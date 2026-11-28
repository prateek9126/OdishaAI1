const express = require('express');
const memoryJournalController = require('../controllers/memoryJournalController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', memoryJournalController.getJournal);
router.post('/', memoryJournalController.createEntry);
router.put('/:id', memoryJournalController.updateEntry);
router.delete('/:id', memoryJournalController.deleteEntry);

module.exports = router;
