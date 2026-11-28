const FamilyNetworkService = require('../services/FamilyNetworkService');
const { sendSuccess, sendError } = require('../utils/response');

const familyNetworkController = {
  async getNetwork(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const network = await FamilyNetworkService.getFamilyNetwork(patientId);
      return sendSuccess(res, network, 'Family and relationship network retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getPersonMemories(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const data = await FamilyNetworkService.getPersonMemories(patientId, req.params.personId);
      if (!data) {
        return sendError(res, 'Person not found in network', 404);
      }
      return sendSuccess(res, data, 'Person memories and shared events retrieved');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = familyNetworkController;
