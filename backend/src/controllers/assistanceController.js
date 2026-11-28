const AssistanceEvent = require('../models/AssistanceEvent');
const CognitiveProfilingService = require('../services/CognitiveProfilingService');
const AdaptiveAssistanceService = require('../services/AdaptiveAssistanceService');
const { successResponse, errorResponse } = require('../utils/response');
const { sanitizeString } = require('../utils/validator');
const { logAudit } = require('../utils/logger');

const assistanceController = {
  async recordEvent(req, res) {
    try {
      const { difficulty_category, context, assistance_level = 3, outcome = 'resolved' } = req.body;

      if (!difficulty_category) {
        return errorResponse(res, 'Difficulty category is required', 400);
      }

      if (!context || !sanitizeString(context)) {
        return errorResponse(res, 'Encounter context is required', 400);
      }

      const event = CognitiveProfilingService.recordEvent({
        patientId: req.targetPatientId,
        difficultyCategory: difficulty_category,
        context: sanitizeString(context),
        assistanceLevel: parseInt(assistance_level, 10),
        outcome
      });

      logAudit(req.user.id, 'RECORD_ASSISTANCE_EVENT', 'assistance_events', event.id);

      return successResponse(res, event, 'Assistance event logged', 201);
    } catch (err) {
      console.error('recordEvent error:', err);
      return errorResponse(res, err.message || 'Failed to record assistance event', 400);
    }
  },

  async getEvents(req, res) {
    try {
      const limit = parseInt(req.query.limit || '50', 10);
      const category = req.query.category || null;

      const events = AssistanceEvent.findAllByPatientId(req.targetPatientId, limit, category);
      return successResponse(res, events);
    } catch (err) {
      console.error('getEvents error:', err);
      return errorResponse(res, 'Failed to fetch assistance events', 500);
    }
  },

  async submitFeedback(req, res) {
    try {
      const { assistance_event_id, feedback, correction } = req.body;

      if (!feedback || !sanitizeString(feedback)) {
        return errorResponse(res, 'Caregiver feedback note is required', 400);
      }

      const entry = CognitiveProfilingService.recordCaregiverFeedback({
        patientId: req.targetPatientId,
        assistanceEventId: assistance_event_id ? parseInt(assistance_event_id, 10) : null,
        feedback: sanitizeString(feedback),
        correction: correction ? sanitizeString(correction) : null
      });

      logAudit(req.user.id, 'CAREGIVER_FEEDBACK', 'caregiver_feedback', entry.id);

      return successResponse(res, entry, 'Caregiver feedback recorded', 201);
    } catch (err) {
      console.error('submitFeedback error:', err);
      return errorResponse(res, 'Failed to record caregiver feedback', 500);
    }
  },

  async getProfileSummary(req, res) {
    try {
      const days = parseInt(req.query.days || '7', 10);
      const summary = CognitiveProfilingService.getProfileSummary(req.targetPatientId, days);
      return successResponse(res, summary);
    } catch (err) {
      console.error('getProfileSummary error:', err);
      return errorResponse(res, 'Failed to generate cognitive assistance profile', 500);
    }
  },

  async queryAssistance(req, res) {
    try {
      const { query, level } = req.body;

      if (!query || !sanitizeString(query)) {
        return errorResponse(res, 'Query text is required', 400);
      }

      const result = await AdaptiveAssistanceService.processQuery({
        patientId: req.targetPatientId,
        queryText: sanitizeString(query),
        requestedLevel: level ? parseInt(level, 10) : null
      });

      return successResponse(res, result);
    } catch (err) {
      console.error('queryAssistance error:', err);
      return errorResponse(res, 'Failed to resolve assistance query', 500);
    }
  }
};

module.exports = assistanceController;
