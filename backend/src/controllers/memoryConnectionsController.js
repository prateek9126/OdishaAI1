const PersonalMemoryConnectionService = require('../services/PersonalMemoryConnectionService');
const { successResponse, errorResponse } = require('../utils/response');

const memoryConnectionsController = {
  /**
   * GET /api/memory-connections/:id
   * Retrieves deep multi-entity connection graph for a memory
   */
  async getConnections(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const memoryId = parseInt(req.params.id, 10);

      const graph = await PersonalMemoryConnectionService.getMemoryConnections(patientId, memoryId);
      if (!graph) {
        return errorResponse(res, 'Memory not found', 404);
      }

      return successResponse(res, graph, 'Memory connections retrieved');
    } catch (err) {
      console.error('getConnections error:', err);
      return errorResponse(res, 'Failed to fetch memory connections', 500);
    }
  },

  /**
   * GET /api/memory-connections/search
   * Finds connected clusters by query across people, objects, and memories
   */
  async searchConnections(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const query = (req.query.q || req.query.query || '').trim();

      const results = await PersonalMemoryConnectionService.findConnectionsByQuery(patientId, query);
      return successResponse(res, results, 'Connected memory clusters retrieved');
    } catch (err) {
      console.error('searchConnections error:', err);
      return errorResponse(res, 'Failed to search connected memories', 500);
    }
  }
};

module.exports = memoryConnectionsController;
