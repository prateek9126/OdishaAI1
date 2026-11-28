const SmartReminder = require('../models/SmartReminder');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/response');

const smartRemindersController = {
  async getAll(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const status = req.query.status || null;
      const reminders = SmartReminder.findAllByPatientId(patientId, { status });
      return sendSuccess(res, reminders, 'Smart reminders retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getOne(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const reminder = SmartReminder.findById(req.params.id, patientId);
      if (!reminder) {
        return sendError(res, 'Smart reminder not found', 404);
      }
      return sendSuccess(res, reminder, 'Smart reminder retrieved');
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { title, description, linked_memory_id, is_recurring } = req.body;
      const scheduled_time = req.body.scheduled_time || (req.body.reminder_time ? (req.body.reminder_date ? `${req.body.reminder_date}T${req.body.reminder_time}` : req.body.reminder_time) : null);
      const validTypes = ['scheduled', 'event_based', 'caregiver_created', 'patient_created', 'object_prompt'];
      const rawType = req.body.reminder_type || req.body.category || 'scheduled';
      const reminder_type = validTypes.includes(rawType) ? rawType : (rawType === 'appointment' ? 'event_based' : 'scheduled');

      if (!title || !title.trim()) {
        return sendError(res, 'Title is required', 400);
      }
      if (!scheduled_time) {
        return sendError(res, 'Scheduled time is required', 400);
      }

      const reminder = SmartReminder.create({
        patientId,
        title: title.trim(),
        description: description || '',
        reminderType: reminder_type || 'scheduled',
        scheduledTime: scheduled_time,
        linkedMemoryId: linked_memory_id || null,
        isRecurring: is_recurring ? 1 : 0,
        createdByRole: req.user.role || 'patient'
      });

      AuditLog.log({
        userId: req.user.id,
        action: 'CREATE_SMART_REMINDER',
        resourceType: 'smart_reminder',
        resourceId: String(reminder.id)
      });

      return sendSuccess(res, reminder, 'Smart reminder created successfully', 201);
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const reminder = SmartReminder.update(req.params.id, patientId, req.body);
      if (!reminder) {
        return sendError(res, 'Smart reminder not found or not permitted to update', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'UPDATE_SMART_REMINDER',
        resourceType: 'smart_reminder',
        resourceId: String(reminder.id)
      });

      return sendSuccess(res, reminder, 'Smart reminder updated successfully');
    } catch (err) {
      next(err);
    }
  },

  async dismiss(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const reminder = SmartReminder.dismiss(req.params.id, patientId);
      if (!reminder) {
        return sendError(res, 'Smart reminder not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'DISMISS_SMART_REMINDER',
        resourceType: 'smart_reminder',
        resourceId: req.params.id
      });

      return sendSuccess(res, reminder, 'Smart reminder dismissed');
    } catch (err) {
      next(err);
    }
  },

  async delete(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const success = SmartReminder.delete(req.params.id, patientId);
      if (!success) {
        return sendError(res, 'Smart reminder not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'DELETE_SMART_REMINDER',
        resourceType: 'smart_reminder',
        resourceId: req.params.id
      });

      return sendSuccess(res, { id: req.params.id }, 'Smart reminder deleted');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = smartRemindersController;
