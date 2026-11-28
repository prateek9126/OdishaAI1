const express = require('express');
const familyTreeController = require('../controllers/familyTreeController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, resolveTargetPatient);

// Family Tree structure & members
router.get('/', familyTreeController.getFamilyTree);
router.post('/members', familyTreeController.addFamilyMember);
router.put('/members/:personId', familyTreeController.updateFamilyMember);
router.delete('/members/:personId', familyTreeController.deleteFamilyMember);

// Family relationships (edges)
router.post('/relationships', familyTreeController.addRelationship);
router.put('/relationships/:relationshipId', familyTreeController.updateRelationship);
router.delete('/relationships/:relationshipId', familyTreeController.deleteRelationship);

// Specific member details & memories
router.get('/:personId', familyTreeController.getPersonProfile);
router.get('/:personId/memories', familyTreeController.getPersonMemories);
router.get('/:personId/photos', familyTreeController.getPersonPhotos);
router.get('/:personId/events', familyTreeController.getPersonEvents);
router.get('/:personId/connections', familyTreeController.getPersonConnections);
router.post('/:personId/search', familyTreeController.searchPersonMemories);
router.post('/:personId/memories', familyTreeController.addPersonMemory);

module.exports = router;
