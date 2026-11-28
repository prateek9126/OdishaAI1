const ConversationMemoryService = require('../services/ConversationMemoryService');
const ConversationContext = require('../models/ConversationContext');
const { successResponse, errorResponse } = require('../utils/response');

const conversationController = {
  /**
   * GET /api/conversation/context
   * Retrieves active conversation session context
   */
  async getContext(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const context = ConversationContext.getActive(patientId);

      return successResponse(res, {
        active: Boolean(context),
        context: context || null
      }, 'Conversation context retrieved');
    } catch (err) {
      console.error('getContext error:', err);
      return errorResponse(res, 'Failed to fetch conversation context', 500);
    }
  },

  /**
   * POST /api/conversation/context
   * Updates or seeds conversation context
   */
  async updateContext(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { query, response, entityType, entityId, entityName, metadata, ttlMinutes } = req.body;

      const updated = ConversationContext.updateContext({
        patientId,
        activeEntityType: entityType,
        activeEntityId: entityId,
        activeEntityName: entityName,
        lastQuery: query,
        lastResponse: response,
        contextMetadata: metadata || {},
        ttlMinutes: ttlMinutes || 30
      });

      return successResponse(res, updated, 'Conversation context updated');
    } catch (err) {
      console.error('updateContext error:', err);
      return errorResponse(res, 'Failed to update conversation context', 500);
    }
  },

  /**
   * DELETE /api/conversation/context
   * Resets active conversation context
   */
  async resetContext(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      ConversationMemoryService.resetContext(patientId);
      return successResponse(res, { reset: true }, 'Conversation context cleared');
    } catch (err) {
      console.error('resetContext error:', err);
      return errorResponse(res, 'Failed to reset conversation context', 500);
    }
  }
};

module.exports = conversationController;
