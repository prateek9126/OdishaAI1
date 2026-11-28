const ProactiveAssistanceService = require('../services/ProactiveAssistanceService');
const PersonalizedLearningService = require('../services/PersonalizedLearningService');
const { sendSuccess, sendError } = require('../utils/response');

const dailyAssistanceController = {
  async getOverview(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const targetDate = req.query.date || null;
      const overview = await ProactiveAssistanceService.getDailyOverview(patientId, targetDate);
      return sendSuccess(res, overview, 'Daily assistance overview retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getUpcoming(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const overview = await ProactiveAssistanceService.getDailyOverview(patientId);
      return sendSuccess(res, {
        proactive_message: overview.proactive_message,
        upcoming_visits: overview.upcoming_visits,
        routines: overview.routines.filter(r => !r.is_completed)
      }, 'Upcoming assistance events retrieved');
    } catch (err) {
      next(err);
    }
  },

  async updatePreferences(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const profile = PersonalizedLearningService.updatePersonalizationProfile(patientId, req.body);
      return sendSuccess(res, profile, 'Assistance preferences updated');
    } catch (err) {
      next(err);
    }
  },

  async queryContextual(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { query, previous_context } = req.body;
      if (!query || !query.trim()) {
        return sendError(res, 'Query text is required', 400);
      }

      const result = await ProactiveAssistanceService.handleContextualQuery({
        patientId,
        queryText: query,
        previousContext: previous_context
      });

      if (!result) {
        // Fallback to overview proactive message
        const overview = await ProactiveAssistanceService.getDailyOverview(patientId);
        return sendSuccess(res, {
          query,
          answer: overview.proactive_message,
          context_type: 'general_daily',
          grounded_sources: ['routines', 'smart_reminders']
        });
      }

      return sendSuccess(res, result, 'Contextual response generated');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = dailyAssistanceController;
