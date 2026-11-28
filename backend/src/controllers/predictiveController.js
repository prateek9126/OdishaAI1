const PredictiveAssistanceService = require('../services/PredictiveAssistanceService');
const PredictiveSuggestion = require('../models/PredictiveSuggestion');
const { successResponse, errorResponse } = require('../utils/response');

const predictiveController = {
  /**
   * GET /api/predictive/assistance
   * Returns grounded predictive cognitive assistance suggestions
   */
  async getSuggestions(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const limit = parseInt(req.query.limit, 10) || 5;

      const result = await PredictiveAssistanceService.getPredictiveAssistance(patientId, { limit });
      return successResponse(res, result, 'Predictive suggestions retrieved');
    } catch (err) {
      console.error('getSuggestions error:', err);
      return errorResponse(res, 'Failed to fetch predictive suggestions', 500);
    }
  },

  /**
   * GET /api/predictive/preferences
   * Returns patient assistance preferences
   */
  async getPreferences(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const prefs = PredictiveAssistanceService.getPredictivePreferences(patientId);
      return successResponse(res, prefs, 'Predictive preferences retrieved');
    } catch (err) {
      console.error('getPreferences error:', err);
      return errorResponse(res, 'Failed to fetch predictive preferences', 500);
    }
  },

  /**
   * PUT /api/predictive/preferences
   * Updates patient assistance preferences
   */
  async updatePreferences(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const updated = PredictiveAssistanceService.updatePredictivePreferences(patientId, req.body);
      return successResponse(res, updated, 'Predictive preferences updated');
    } catch (err) {
      console.error('updatePreferences error:', err);
      return errorResponse(res, 'Failed to update predictive preferences', 500);
    }
  },

  /**
   * POST /api/predictive/:id/dismiss
   * Dismisses a specific suggestion
   */
  async dismissSuggestion(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const suggestionId = parseInt(req.params.id, 10);
      const dismissed = PredictiveSuggestion.dismiss(suggestionId, patientId);

      if (!dismissed) {
        return errorResponse(res, 'Suggestion not found or already dismissed', 404);
      }

      return successResponse(res, { id: suggestionId, dismissed: true }, 'Suggestion dismissed');
    } catch (err) {
      console.error('dismissSuggestion error:', err);
      return errorResponse(res, 'Failed to dismiss suggestion', 500);
    }
  },

  /**
   * POST /api/predictive/:id/accept
   * Accepts a specific suggestion
   */
  async acceptSuggestion(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const suggestionId = parseInt(req.params.id, 10);
      const accepted = PredictiveSuggestion.accept(suggestionId, patientId);

      if (!accepted) {
        return errorResponse(res, 'Suggestion not found', 404);
      }

      return successResponse(res, { id: suggestionId, accepted: true }, 'Suggestion accepted');
    } catch (err) {
      console.error('acceptSuggestion error:', err);
      return errorResponse(res, 'Failed to accept suggestion', 500);
    }
  }
};

module.exports = predictiveController;
