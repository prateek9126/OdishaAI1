const VoiceObjectLocationService = require('../services/VoiceObjectLocationService');
const ObjectLocationLog = require('../models/ObjectLocationLog');
const TrackedObject = require('../models/TrackedObject');
const { successResponse, errorResponse } = require('../utils/response');
const { logAudit } = require('../utils/logger');

const voiceObjectLocationController = {
  /**
   * POST /api/objects/voice/interpret
   * Natural Language Understanding & Gemini extraction from spoken/transcribed text
   */
  async interpretVoice(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { transcript, language = 'en' } = req.body;

      if (!transcript || typeof transcript !== 'string') {
        return errorResponse(res, 'Spoken or transcribed text is required', 400);
      }

      const interpretation = await VoiceObjectLocationService.interpretVoiceInput({
        transcript,
        language,
        patientId,
        speakerId: req.user.id
      });

      return successResponse(res, interpretation, 'Voice input interpreted successfully');
    } catch (err) {
      console.error('interpretVoice error:', err);
      return errorResponse(res, 'Failed to interpret voice input', 500);
    }
  },

  /**
   * POST /api/objects/voice/confirm-save
   * Review & Confirm step: saves interpreted object location to SQLite database
   */
  async confirmSave(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const {
        objectName,
        location,
        room,
        additionalDetails,
        action = 'PLACED',
        verificationStatus = 'verified',
        previousLocation,
        rawTranscript,
        confidence = 0.95
      } = req.body;

      if (!objectName || !objectName.trim()) {
        return errorResponse(res, 'Object name is required', 400);
      }

      if (action !== 'USED' && action !== 'MISSING' && (!location || !location.trim())) {
        return errorResponse(res, 'Location is required to record object placement', 400);
      }

      const result = await VoiceObjectLocationService.confirmAndSave({
        patientId,
        objectName: objectName.trim(),
        location: location ? location.trim() : '',
        room: room || null,
        additionalDetails: additionalDetails || null,
        speakerId: req.user.id,
        speakerName: req.user.name,
        updateSource: 'voice',
        action,
        verificationStatus,
        previousLocation: previousLocation || null,
        rawTranscript: rawTranscript || null,
        confidence: typeof confidence === 'number' ? confidence : 0.95
      });

      logAudit(req.user.id, 'VOICE_OBJECT_LOCATION_SAVED', 'object_location_logs', result.saved_log ? result.saved_log.id : null);

      return successResponse(res, result, 'Object location confirmed and saved', 201);
    } catch (err) {
      console.error('confirmSave error:', err);
      return errorResponse(res, err.message || 'Failed to save object location', 500);
    }
  },

  /**
   * POST /api/objects/voice/query
   * Voice Location Retrieval: "Where are my glasses?"
   */
  async queryLocation(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { objectName, queryText, language = 'en' } = req.body;

      if (!objectName && !queryText) {
        return errorResponse(res, 'Either objectName or queryText is required', 400);
      }

      const result = await VoiceObjectLocationService.queryLocation({
        patientId,
        objectName,
        queryText,
        language
      });

      return successResponse(res, result, 'Location retrieved');
    } catch (err) {
      console.error('queryLocation error:', err);
      return errorResponse(res, 'Failed to query object location', 500);
    }
  },

  /**
   * GET /api/objects/voice/history
   * Complete location audit trail and recent interactions
   */
  async getLocationHistory(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const objectName = req.query.objectName;
      const limit = parseInt(req.query.limit || '30', 10);

      let history = [];
      if (objectName) {
        history = ObjectLocationLog.findHistoryByObjectName(patientId, objectName, limit);
      } else {
        history = ObjectLocationLog.findRecentInteractions(patientId, limit);
      }

      return successResponse(res, history, 'Object location history retrieved');
    } catch (err) {
      console.error('getLocationHistory error:', err);
      return errorResponse(res, 'Failed to retrieve location history', 500);
    }
  },

  /**
   * GET /api/objects/voice/latest
   * All tracked belongings with their latest valid location
   */
  async getLatestLocations(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const latest = ObjectLocationLog.findAllLatest(patientId);
      return successResponse(res, latest, 'Latest object locations retrieved');
    } catch (err) {
      console.error('getLatestLocations error:', err);
      return errorResponse(res, 'Failed to retrieve latest locations', 500);
    }
  },

  /**
   * POST /api/objects/voice/correct
   * Correct a recorded object location
   */
  async correctLocation(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { objectName, newLocation, room, reason } = req.body;

      if (!objectName || !newLocation) {
        return errorResponse(res, 'objectName and newLocation are required', 400);
      }

      const corrected = ObjectLocationLog.correctLocation(
        patientId,
        objectName.trim(),
        newLocation.trim(),
        room || null,
        reason || 'Voice location correction'
      );

      // Also update TrackedObject
      const tracked = TrackedObject.findByName(patientId, objectName.trim());
      if (tracked) {
        TrackedObject.update(tracked.id, patientId, {
          current_location: newLocation.trim(),
          room: room || tracked.room,
          verification_status: 'verified',
          status: 'present'
        });
      }

      return successResponse(res, corrected, 'Location corrected successfully');
    } catch (err) {
      console.error('correctLocation error:', err);
      return errorResponse(res, 'Failed to correct location', 500);
    }
  },

  /**
   * PUT /api/voice-memory/location/:id
   * Update or correct location for a specific object by ID
   */
  async updateLocationById(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const id = parseInt(req.params.id, 10);
      const { location, newLocation, room, reason } = req.body;

      const obj = TrackedObject.findById(id, patientId);
      if (!obj) {
        return errorResponse(res, 'Tracked object not found', 404);
      }

      const newLoc = (location || newLocation || '').trim();
      if (!newLoc) {
        return errorResponse(res, 'New location is required', 400);
      }

      const corrected = ObjectLocationLog.correctLocation(
        patientId,
        obj.object_name,
        newLoc,
        room || obj.room,
        reason || 'Location updated via API'
      );

      TrackedObject.update(id, patientId, {
        current_location: newLoc,
        room: room || obj.room,
        verification_status: 'verified',
        status: 'present'
      });

      return successResponse(res, corrected, 'Location updated successfully');
    } catch (err) {
      console.error('updateLocationById error:', err);
      return errorResponse(res, 'Failed to update location', 500);
    }
  }
};

module.exports = voiceObjectLocationController;
