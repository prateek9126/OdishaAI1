const IntelligentTimelineService = require('../services/IntelligentTimelineService');
const CognitiveRecoveryService = require('../services/CognitiveRecoveryService');
const { successResponse, errorResponse } = require('../utils/response');

const intelligentTimelineController = {
  /**
   * GET /api/intelligent-timeline
   * Retrieves chronological memory timeline with multi-scale views and filtering
   */
  async getTimeline(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const {
        view,
        date,
        person,
        object,
        location,
        search
      } = req.query;

      const timeline = await IntelligentTimelineService.getIntelligentTimeline(patientId, {
        view,
        date,
        person,
        object,
        location,
        search
      });

      return successResponse(res, timeline, 'Intelligent timeline retrieved');
    } catch (err) {
      console.error('getTimeline error:', err);
      return errorResponse(res, 'Failed to fetch intelligent timeline', 500);
    }
  },

  /**
   * GET /api/intelligent-timeline/recovery
   * Retrieves cognitive recovery metrics, autonomy rates, reduced find query rates,
   * daily progress breakdown, and timeline recovery milestones.
   */
  async getRecovery(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { days } = req.query;

      const recovery = await CognitiveRecoveryService.getRecoveryOverview(patientId, {
        days: days ? parseInt(days, 10) : 14
      });

      return successResponse(res, recovery, 'Cognitive recovery timeline metrics retrieved');
    } catch (err) {
      console.error('getRecovery error:', err);
      return errorResponse(res, 'Failed to fetch recovery metrics', 500);
    }
  },

  /**
   * POST /api/intelligent-timeline/recovery/log-autonomy
   * Allows logging an autonomous progress event (e.g. patient ate on their own,
   * took medicine without reminder, or found glasses independently).
   */
  async logAutonomy(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { routineId, actionName, category, date, notes } = req.body;

      const updated = await CognitiveRecoveryService.logAutonomyEvent(patientId, {
        routineId,
        actionName,
        category,
        date,
        notes
      });

      return successResponse(res, updated, 'Autonomous progress logged successfully', 201);
    } catch (err) {
      console.error('logAutonomy error:', err);
      return errorResponse(res, 'Failed to log autonomy progress', 500);
    }
  },

  /**
   * GET /api/intelligent-timeline/:eventId
   * Retrieves detailed timeline event node and its connected context
   */
  async getEventDetail(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { eventId } = req.params;

      const detail = await IntelligentTimelineService.getEventDetail(patientId, eventId);
      if (!detail) {
        return errorResponse(res, 'Timeline event not found', 404);
      }

      return successResponse(res, detail, 'Timeline event detail retrieved');
    } catch (err) {
      console.error('getEventDetail error:', err);
      return errorResponse(res, 'Failed to fetch timeline event detail', 500);
    }
  }
};

module.exports = intelligentTimelineController;
