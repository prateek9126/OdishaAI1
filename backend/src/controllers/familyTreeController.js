const FamilyTreeService = require('../services/FamilyTreeService');
const FamilyRelationship = require('../models/FamilyRelationship');
const { successResponse, errorResponse } = require('../utils/response');

const familyTreeController = {
  /**
   * GET /api/family-tree
   * Get full interactive family tree structure
   */
  async getFamilyTree(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const tree = await FamilyTreeService.getFamilyTree(patientId);
      return successResponse(res, tree, 'Family tree retrieved successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/family-tree/:personId
   * Get specific family member profile and stats
   */
  async getPersonProfile(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);
      if (isNaN(personId)) {
        return errorResponse(res, 'Invalid person ID', 400);
      }

      const profile = await FamilyTreeService.getPersonProfile(personId, patientId);
      if (!profile) {
        return errorResponse(res, 'Family member not found', 404);
      }

      return successResponse(res, profile, 'Family member profile retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/family-tree/:personId/memories
   * Get chronological memories for a family member
   */
  async getPersonMemories(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);
      const limit = parseInt(req.query.limit || '50', 10);

      const memories = await FamilyTreeService.getPersonMemories(personId, patientId, limit);
      return successResponse(res, memories, 'Memories for family member retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/family-tree/:personId/photos
   * Get photographs associated with this family member
   */
  async getPersonPhotos(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);
      const limit = parseInt(req.query.limit || '50', 10);

      const photos = await FamilyTreeService.getPersonPhotos(personId, patientId, limit);
      return successResponse(res, photos, 'Photographs retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/family-tree/:personId/events
   * Get shared events for this family member
   */
  async getPersonEvents(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);

      const events = await FamilyTreeService.getPersonEvents(personId, patientId);
      return successResponse(res, events, 'Shared events retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/family-tree/:personId/connections
   * Get relational and graph connections
   */
  async getPersonConnections(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);

      const connections = await FamilyTreeService.getPersonConnections(personId, patientId);
      return successResponse(res, connections, 'Connections retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/family-tree/:personId/search
   * Natural language memory search for a specific family member
   */
  async searchPersonMemories(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);
      const { queryText, language = 'en' } = req.body;

      if (!queryText) {
        return errorResponse(res, 'A search query is required', 400);
      }

      const searchResult = await FamilyTreeService.searchPersonMemories({
        personId,
        patientId,
        queryText,
        language
      });

      return successResponse(res, searchResult, 'Search completed.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/family-tree/members
   * Add a new family member
   */
  async addFamilyMember(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { name, relationship, description, phone, notes, photo_url, generation, birth_date } = req.body;

      if (!name || !name.trim()) {
        return errorResponse(res, 'Family member name is required', 400);
      }

      if (!relationship || !relationship.trim()) {
        return errorResponse(res, 'Relationship is required', 400);
      }

      const newMember = await FamilyTreeService.addFamilyMember({
        patientId,
        name: name.trim(),
        relationship: relationship.trim(),
        description: description || '',
        phone: phone || '',
        notes: notes || '',
        photoUrl: photo_url || null,
        generation: generation !== undefined ? parseInt(generation, 10) : null,
        birthDate: birth_date || null,
        authorUserId: req.user.id
      });

      return successResponse(res, newMember, 'Family member added successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/family-tree/members/:personId
   * Update a family member
   */
  async updateFamilyMember(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);

      const updated = await FamilyTreeService.updateFamilyMember(personId, patientId, req.body, req.user.id);
      if (!updated) {
        return errorResponse(res, 'Family member not found', 404);
      }

      return successResponse(res, updated, 'Family member updated successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/family-tree/members/:personId
   * Delete a family member
   */
  async deleteFamilyMember(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);

      const deleted = await FamilyTreeService.deleteFamilyMember(personId, patientId, req.user.id);
      if (!deleted) {
        return errorResponse(res, 'Family member not found', 404);
      }

      return successResponse(res, { id: personId }, 'Family member removed successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/family-tree/relationships
   * Add a relationship line between two family members
   */
  async addRelationship(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { person_id_a, person_id_b, relationship_type, relation_label, generation_offset = 0, notes = '' } = req.body;

      if (!person_id_a || !person_id_b) {
        return errorResponse(res, 'Both person IDs are required to create a relationship', 400);
      }

      if (!relationship_type || !relation_label) {
        return errorResponse(res, 'Relationship type and label are required', 400);
      }

      const rel = await FamilyTreeService.addRelationship({
        patientId,
        personIdA: parseInt(person_id_a, 10),
        personIdB: parseInt(person_id_b, 10),
        relationshipType: relationship_type.trim(),
        relationLabel: relation_label.trim(),
        generationOffset: parseInt(generation_offset, 10) || 0,
        notes: notes || '',
        authorUserId: req.user.id
      });

      return successResponse(res, rel, 'Family relationship created successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/family-tree/relationships/:relationshipId
   * Update relationship line
   */
  async updateRelationship(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const relationshipId = parseInt(req.params.relationshipId, 10);

      const updated = FamilyRelationship.update(relationshipId, patientId, req.body);
      if (!updated) {
        return errorResponse(res, 'Relationship not found', 404);
      }

      return successResponse(res, updated, 'Family relationship updated.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/family-tree/relationships/:relationshipId
   * Delete relationship line
   */
  async deleteRelationship(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const relationshipId = parseInt(req.params.relationshipId, 10);

      const deleted = await FamilyTreeService.deleteRelationship(relationshipId, patientId, req.user.id);
      if (!deleted) {
        return errorResponse(res, 'Relationship not found', 404);
      }

      return successResponse(res, { id: relationshipId }, 'Relationship deleted successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/family-tree/:personId/memories
   * Add a personal memory linked to a family member
   */
  async addPersonMemory(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const personId = parseInt(req.params.personId, 10);
      const { title, description, category = 'Family', event_date = null, media_url = null, verification_status = 'caregiver_verified' } = req.body;

      if (!title || !title.trim()) {
        return errorResponse(res, 'Memory title is required', 400);
      }

      if (!description || !description.trim()) {
        return errorResponse(res, 'Memory description is required', 400);
      }

      const memory = await FamilyTreeService.addPersonMemory({
        personId,
        patientId,
        title: title.trim(),
        description: description.trim(),
        category,
        eventDate: event_date,
        mediaUrl: media_url,
        verificationStatus: verification_status,
        authorRole: req.user.role,
        authorName: req.user.name,
        authorUserId: req.user.id
      });

      return successResponse(res, memory, 'Memory associated with family member.', 201);
    } catch (err) {
      next(err);
    }
  }
};

module.exports = familyTreeController;
