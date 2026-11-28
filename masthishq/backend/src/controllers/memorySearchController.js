const NaturalLanguageMemorySearchService = require('../services/NaturalLanguageMemorySearchService');
const { successResponse, errorResponse } = require('../utils/response');

const memorySearchController = {
  /**
   * POST /api/memory-search/query or GET /api/memory-search/query
   * Unified natural-language search across text, people, objects, events, dates, and media
   */
  async search(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const queryText = (req.body.query || req.body.q || req.query.q || req.query.query || '').trim();

      if (!queryText) {
        return errorResponse(res, 'Search query is required', 400);
      }

      const options = {
        category: req.body.category || req.query.category,
        verifiedOnly: req.body.verifiedOnly || req.query.verifiedOnly === 'true'
      };

      const results = await NaturalLanguageMemorySearchService.search(patientId, queryText, options);
      return successResponse(res, results, 'Memory search executed');
    } catch (err) {
      console.error('memorySearch error:', err);
      return errorResponse(res, 'Failed to execute memory search', 500);
    }
  }
};

module.exports = memorySearchController;
