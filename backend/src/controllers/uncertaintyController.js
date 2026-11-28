const UncertaintyManagementService = require('../services/UncertaintyManagementService');
const UncertaintyRecord = require('../models/UncertaintyRecord');
const { successResponse, errorResponse } = require('../utils/response');

const uncertaintyController = {
  /**
   * GET /api/uncertainty/review
   * Retrieves caregiver review queue of uncertainties, conflicts, and gaps
   */
  async getReviewQueue(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const queue = await UncertaintyManagementService.getCaregiverReviewQueue(patientId);

      return successResponse(res, {
        total_pending: queue.length,
        records: queue
      }, 'Caregiver uncertainty review queue retrieved');
    } catch (err) {
      console.error('getReviewQueue error:', err);
      return errorResponse(res, 'Failed to fetch uncertainty review queue', 500);
    }
  },

  /**
   * POST /api/uncertainty/:id/resolve
   * Caregiver resolves an uncertainty record
   */
  async resolveUncertainty(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const recordId = parseInt(req.params.id, 10);
      const { status = 'resolved_by_caregiver', notes = '' } = req.body;

      const updated = await UncertaintyManagementService.resolveUncertainty(patientId, recordId, {
        status,
        notes
      });

      if (!updated) {
        return errorResponse(res, 'Uncertainty record not found', 404);
      }

      return successResponse(res, updated, 'Uncertainty record resolved successfully');
    } catch (err) {
      console.error('resolveUncertainty error:', err);
      return errorResponse(res, 'Failed to resolve uncertainty record', 500);
    }
  },

  /**
   * POST /api/uncertainty/check
   * Evaluates query text for ambiguities (e.g. multiple people named Rahul)
   */
  async checkAmbiguity(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { queryText, retrievalResults } = req.body;

      if (!queryText || !queryText.trim()) {
        return errorResponse(res, 'queryText is required', 400);
      }

      const evaluation = await UncertaintyManagementService.evaluateQueryUncertainty(
        patientId,
        queryText.trim(),
        retrievalResults || {}
      );

      return successResponse(res, evaluation, 'Query evaluated for uncertainty');
    } catch (err) {
      console.error('checkAmbiguity error:', err);
      return errorResponse(res, 'Failed to evaluate uncertainty', 500);
    }
  }
};

module.exports = uncertaintyController;
