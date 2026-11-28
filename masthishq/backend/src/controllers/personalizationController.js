const PersonalizedLearningService = require('../services/PersonalizedLearningService');
const { sendSuccess, sendError } = require('../utils/response');

const personalizationController = {
  getProfile(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const profile = PersonalizedLearningService.getPersonalizationProfile(patientId);
      return sendSuccess(res, profile, 'Personalization profile retrieved');
    } catch (err) {
      next(err);
    }
  },

  updateProfile(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const profile = PersonalizedLearningService.updatePersonalizationProfile(patientId, req.body);
      return sendSuccess(res, profile, 'Personalization profile updated');
    } catch (err) {
      next(err);
    }
  },

  getAssistancePatterns(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const patterns = PersonalizedLearningService.getAssistancePatterns(patientId);
      return sendSuccess(res, patterns, 'Assistance patterns retrieved');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = personalizationController;
