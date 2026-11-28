const Person = require('../models/Person');
const { successResponse, errorResponse } = require('../utils/response');
const { sanitizeString } = require('../utils/validator');
const { logAudit } = require('../utils/logger');

const peopleController = {
  async getPeople(req, res) {
    try {
      const search = req.query.search || null;
      const people = Person.findAllByPatientId(req.targetPatientId, search);
      return successResponse(res, people);
    } catch (err) {
      console.error('getPeople error:', err);
      return errorResponse(res, 'Failed to fetch recognized people', 500);
    }
  },

  async getPersonById(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const person = Person.findById(id, req.targetPatientId);

      if (!person) {
        return errorResponse(res, 'Person profile not found', 404);
      }

      return successResponse(res, person);
    } catch (err) {
      console.error('getPersonById error:', err);
      return errorResponse(res, 'Failed to fetch person profile', 500);
    }
  },

  async createPerson(req, res) {
    try {
      const { name, relationship, description, phone, last_interaction, notes, verification_status } = req.body;

      if (!name || !sanitizeString(name)) {
        return errorResponse(res, 'Name is required', 400);
      }

      if (!relationship || !sanitizeString(relationship)) {
        return errorResponse(res, 'Relationship is required', 400);
      }

      const validStatus = ['unverified', 'caregiver_verified', 'evidence_supported', 'needs_review'].includes(verification_status)
        ? verification_status
        : 'unverified';

      const newPerson = Person.create({
        patientId: req.targetPatientId,
        name: sanitizeString(name),
        relationship: sanitizeString(relationship),
        description: sanitizeString(description || ''),
        phone: sanitizeString(phone || ''),
        lastInteraction: sanitizeString(last_interaction || ''),
        notes: sanitizeString(notes || ''),
        verificationStatus: validStatus
      });

      logAudit(req.user.id, 'CREATE_PERSON', 'people', newPerson.id);

      return successResponse(res, newPerson, 'Recognized person profile created', 201);
    } catch (err) {
      console.error('createPerson error:', err);
      return errorResponse(res, 'Failed to create person profile', 500);
    }
  },

  async updatePerson(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const updated = Person.update(id, req.targetPatientId, req.body);

      if (!updated) {
        return errorResponse(res, 'Person profile not found', 404);
      }

      logAudit(req.user.id, 'UPDATE_PERSON', 'people', id);

      return successResponse(res, updated, 'Person profile updated');
    } catch (err) {
      console.error('updatePerson error:', err);
      return errorResponse(res, 'Failed to update person profile', 500);
    }
  },

  async deletePerson(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const deleted = Person.delete(id, req.targetPatientId);

      if (!deleted) {
        return errorResponse(res, 'Person profile not found or already deleted', 404);
      }

      logAudit(req.user.id, 'DELETE_PERSON', 'people', id);

      return successResponse(res, null, 'Person profile deleted');
    } catch (err) {
      console.error('deletePerson error:', err);
      return errorResponse(res, 'Failed to delete person profile', 500);
    }
  }
};

module.exports = peopleController;
