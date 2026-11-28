const TrackedObject = require('../models/TrackedObject');
const { successResponse, errorResponse } = require('../utils/response');
const { sanitizeString } = require('../utils/validator');
const { logAudit } = require('../utils/logger');

const objectsController = {
  async getObjects(req, res) {
    try {
      const objects = TrackedObject.findAllByPatientId(req.targetPatientId);
      return successResponse(res, objects);
    } catch (err) {
      console.error('getObjects error:', err);
      return errorResponse(res, 'Failed to fetch tracked objects', 500);
    }
  },

  async getObjectById(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const obj = TrackedObject.findById(id, req.targetPatientId);

      if (!obj) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      const history = TrackedObject.getHistory(id);
      return successResponse(res, { ...obj, history });
    } catch (err) {
      console.error('getObjectById error:', err);
      return errorResponse(res, 'Failed to fetch object details', 500);
    }
  },

  async createObject(req, res) {
    try {
      const { object_name, description, current_location, reminders } = req.body;

      if (!object_name || !sanitizeString(object_name)) {
        return errorResponse(res, 'Object name is required', 400);
      }

      if (!current_location || !sanitizeString(current_location)) {
        return errorResponse(res, 'Current location is required', 400);
      }

      const newObject = TrackedObject.create({
        patientId: req.targetPatientId,
        objectName: sanitizeString(object_name),
        description: sanitizeString(description || ''),
        currentLocation: sanitizeString(current_location),
        reminders: sanitizeString(reminders || '')
      });

      logAudit(req.user.id, 'CREATE_OBJECT', 'objects', newObject.id);

      return successResponse(res, newObject, 'Tracked object added', 201);
    } catch (err) {
      console.error('createObject error:', err);
      return errorResponse(res, 'Failed to add tracked object', 500);
    }
  },

  async updateObject(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const updated = TrackedObject.update(id, req.targetPatientId, req.body);

      if (!updated) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      logAudit(req.user.id, 'UPDATE_OBJECT', 'objects', id);

      return successResponse(res, updated, 'Tracked object updated');
    } catch (err) {
      console.error('updateObject error:', err);
      return errorResponse(res, 'Failed to update object', 500);
    }
  },

  async deleteObject(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const deleted = TrackedObject.delete(id, req.targetPatientId);

      if (!deleted) {
        return errorResponse(res, 'Tracked object not found or already deleted', 404);
      }

      logAudit(req.user.id, 'DELETE_OBJECT', 'objects', id);

      return successResponse(res, null, 'Tracked object removed');
    } catch (err) {
      console.error('deleteObject error:', err);
      return errorResponse(res, 'Failed to remove object', 500);
    }
  },

  async getObjectHistory(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const obj = TrackedObject.findById(id, req.targetPatientId);

      if (!obj) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      const history = TrackedObject.getHistory(id);
      return successResponse(res, history);
    } catch (err) {
      console.error('getObjectHistory error:', err);
      return errorResponse(res, 'Failed to retrieve object history', 500);
    }
  },

  async recordHistory(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const { location, source_type = 'manual_entry' } = req.body;

      if (!location || !sanitizeString(location)) {
        return errorResponse(res, 'Location string is required', 400);
      }

      const obj = TrackedObject.findById(id, req.targetPatientId);
      if (!obj) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      const entry = TrackedObject.addHistory(id, sanitizeString(location), source_type);
      logAudit(req.user.id, 'OBJECT_LOCATION_RECORDED', 'object_history', entry.id);

      return successResponse(res, entry, 'Location history logged', 201);
    } catch (err) {
      console.error('recordHistory error:', err);
      return errorResponse(res, 'Failed to log object location history', 500);
    }
  }
};

module.exports = objectsController;
