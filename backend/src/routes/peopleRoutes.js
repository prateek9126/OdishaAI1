const express = require('express');
const peopleController = require('../controllers/peopleController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

router.get('/', peopleController.getPeople);
router.post('/', peopleController.createPerson);
router.get('/:id', peopleController.getPersonById);
router.put('/:id', peopleController.updatePerson);
router.delete('/:id', peopleController.deletePerson);

module.exports = router;
