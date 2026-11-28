const RecurringObjectService = require('../services/RecurringObjectService');
const { successResponse, errorResponse } = require('../utils/response');

const objectContextController = {
  /**
   * GET /api/object-context/:id
   * Retrieves complete 3-way location context for an object:
   * 1. Current visual camera detection
   * 2. Last recorded database location
   * 3. Most frequently recorded historical location
   */
  async getObjectContext(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const objectId = parseInt(req.params.id, 10);

      const context = await RecurringObjectService.getObjectContext(patientId, objectId);
      if (!context) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      return successResponse(res, context, 'Object context and 3-way location retrieved');
    } catch (err) {
      console.error('getObjectContext error:', err);
      return errorResponse(res, 'Failed to fetch object context', 500);
    }
  },

  /**
   * GET /api/object-context/frequent-locations
   * Retrieves all patient belongings with frequent vs last location
   */
  async getFrequentLocations(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const list = await RecurringObjectService.getAllFrequentLocations(patientId);
      return successResponse(res, list, 'Frequent object locations retrieved');
    } catch (err) {
      console.error('getFrequentLocations error:', err);
      return errorResponse(res, 'Failed to fetch frequent locations', 500);
    }
  },

  /**
   * POST /api/object-context/:id/correct
   * Allows caregiver or patient to record an explicit location correction
   */
  async correctLocation(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const objectId = parseInt(req.params.id, 10);
      const { newLocation, notes } = req.body;

      if (!newLocation || !newLocation.trim()) {
        return errorResponse(res, 'New location is required', 400);
      }

      const updated = await RecurringObjectService.correctObjectLocation(patientId, objectId, {
        newLocation: newLocation.trim(),
        notes: notes || ''
      });

      if (!updated) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      return successResponse(res, updated, 'Object location corrected successfully');
    } catch (err) {
      console.error('correctLocation error:', err);
      return errorResponse(res, 'Failed to correct object location', 500);
    }
  }
};

module.exports = objectContextController;
