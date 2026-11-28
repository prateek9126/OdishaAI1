const Routine = require('../models/Routine');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/response');

const routinesController = {
  async getAll(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const date = req.query.date || new Date().toISOString().split('T')[0];
      const isPaused = req.query.is_paused !== undefined ? req.query.is_paused === 'true' : null;

      const routines = Routine.findAllByPatientId(patientId, {
        includeCompletionsForDate: date,
        isPaused
      });

      return sendSuccess(res, routines, 'Routines retrieved successfully');
    } catch (err) {
      next(err);
    }
  },

  async getOne(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const routine = Routine.findById(req.params.id, patientId);
      if (!routine) {
        return sendError(res, 'Routine not found', 404);
      }
      return sendSuccess(res, routine, 'Routine retrieved');
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const title = req.body.title;
      const description = req.body.description || '';
      const routine_type = req.body.routine_type || req.body.routineType || req.body.category || 'task';
      const scheduled_time = req.body.scheduled_time || req.body.scheduledTime || req.body.routine_time;
      const days_of_week = req.body.days_of_week || req.body.daysOfWeek;
      const is_caregiver_approved = req.body.is_caregiver_approved !== undefined ? req.body.is_caregiver_approved : req.body.isCaregiverApproved;
      const is_paused = req.body.is_paused !== undefined ? (req.body.is_paused ? 1 : 0) : (req.body.isPaused !== undefined ? (req.body.isPaused ? 1 : 0) : (req.body.is_active !== undefined ? (req.body.is_active ? 0 : 1) : 0));
      const voice_announcement = req.body.voice_announcement || req.body.voiceAnnouncement;
      const spoken_language = req.body.spoken_language || req.body.spokenLanguage || 'en';
      const is_voice_enabled = req.body.is_voice_enabled !== undefined ? (req.body.is_voice_enabled ? 1 : 0) : (req.body.isVoiceEnabled !== undefined ? (req.body.isVoiceEnabled ? 1 : 0) : 1);

      if (!title || !title.trim()) {
        return sendError(res, 'Routine title is required', 400);
      }
      if (!scheduled_time) {
        return sendError(res, 'Scheduled time is required (e.g. "08:30")', 400);
      }

      const validTypes = ['morning', 'medication', 'meal', 'appointment', 'activity', 'evening', 'task'];
      const type = validTypes.includes(routine_type) ? routine_type : 'task';

      const routine = Routine.create({
        patientId,
        title: title.trim(),
        description,
        routineType: type,
        scheduledTime: scheduled_time,
        daysOfWeek: days_of_week || '["mon","tue","wed","thu","fri","sat","sun"]',
        isCaregiverApproved: req.user.role === 'caregiver' ? 1 : (is_caregiver_approved ? 1 : 0),
        isPaused: is_paused ? 1 : 0,
        voice_announcement,
        spoken_language,
        is_voice_enabled
      });

      AuditLog.log({
        userId: req.user.id,
        action: 'CREATE_ROUTINE',
        resourceType: 'routine',
        resourceId: String(routine.id)
      });

      return sendSuccess(res, routine, 'Routine created successfully', 201);
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const routine = Routine.update(req.params.id, patientId, req.body);
      if (!routine) {
        return sendError(res, 'Routine not found or not permitted to update', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'UPDATE_ROUTINE',
        resourceType: 'routine',
        resourceId: String(routine.id)
      });

      return sendSuccess(res, routine, 'Routine updated successfully');
    } catch (err) {
      next(err);
    }
  },

  async delete(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const success = Routine.delete(req.params.id, patientId);
      if (!success) {
        return sendError(res, 'Routine not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'DELETE_ROUTINE',
        resourceType: 'routine',
        resourceId: req.params.id
      });

      return sendSuccess(res, { id: req.params.id }, 'Routine deleted successfully');
    } catch (err) {
      next(err);
    }
  },

  async markComplete(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const completedDate = req.body.completed_date || req.body.completedDate || new Date().toISOString().split('T')[0];
      const notes = req.body.notes || '';
      const completionType = req.body.completion_type || req.body.completionType || 'voice_prompted';
      const autonomyScore = req.body.autonomy_score !== undefined ? req.body.autonomy_score : (req.body.autonomyScore !== undefined ? req.body.autonomyScore : null);

      const completion = Routine.markCompleted({
        routineId: req.params.id,
        patientId,
        completedDate,
        notes,
        completionType,
        autonomyScore
      });

      if (!completion) {
        return sendError(res, 'Routine not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'COMPLETE_ROUTINE',
        resourceType: 'routine',
        resourceId: req.params.id
      });

      return sendSuccess(res, completion, 'Routine marked completed');
    } catch (err) {
      next(err);
    }
  },

  async toggleToday(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const completedDate = req.body.completed_date || new Date().toISOString().split('T')[0];
      const notes = req.body.notes || '';

      const result = Routine.toggleToday({
        routineId: req.params.id,
        patientId,
        completedDate,
        notes
      });

      if (!result) {
        return sendError(res, 'Routine not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'TOGGLE_ROUTINE_TODAY',
        resourceType: 'routine',
        resourceId: req.params.id
      });

      return sendSuccess(res, result, 'Routine completion toggled');
    } catch (err) {
      next(err);
    }
  },

  async getHistory(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const limit = parseInt(req.query.limit, 10) || 30;
      const history = Routine.getHistory(patientId, limit);
      return sendSuccess(res, history, 'Routine history retrieved');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = routinesController;
