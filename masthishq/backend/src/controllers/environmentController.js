const EnvironmentalContextService = require('../services/EnvironmentalContextService');
const { successResponse, errorResponse } = require('../utils/response');

const environmentController = {
  /**
   * POST /api/environment/analyze
   * Explicitly triggered camera scan to analyze scene and identify belongings with 3-way distinction
   */
  async analyze(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { imageBase64, roomHint, simulateObject } = req.body;

      const result = await EnvironmentalContextService.analyzeScene({
        patientId,
        imageBase64,
        roomHint: roomHint || 'Living Space',
        simulateObject
      });

      return successResponse(res, result, 'Environmental scene analyzed successfully');
    } catch (err) {
      console.error('analyzeEnvironment error:', err);
      return errorResponse(res, 'Failed to analyze environmental scene', 500);
    }
  },

  /**
   * GET /api/environment/history
   * Retrieves past environmental scan records
   */
  async getHistory(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const limit = parseInt(req.query.limit, 10) || 20;

      const scans = await EnvironmentalContextService.getScanHistory(patientId, limit);
      return successResponse(res, scans, 'Environmental scan history retrieved');
    } catch (err) {
      console.error('getEnvironmentHistory error:', err);
      return errorResponse(res, 'Failed to fetch environmental history', 500);
    }
  }
};

module.exports = environmentController;
