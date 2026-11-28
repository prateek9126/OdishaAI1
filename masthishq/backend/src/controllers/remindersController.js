const Reminder = require('../models/Reminder');
const { successResponse, errorResponse } = require('../utils/response');
const { sanitizeString } = require('../utils/validator');
const { logAudit } = require('../utils/logger');

const remindersController = {
  async getReminders(req, res) {
    try {
      const reminders = Reminder.findAllByPatientId(req.targetPatientId);
      return successResponse(res, reminders);
    } catch (err) {
      console.error('getReminders error:', err);
      return errorResponse(res, 'Failed to fetch reminders', 500);
    }
  },

  async createReminder(req, res) {
    try {
      const { title, description, reminder_time, status = 'pending' } = req.body;

      if (!title || !sanitizeString(title)) {
        return errorResponse(res, 'Reminder title is required', 400);
      }

      if (!reminder_time || !sanitizeString(reminder_time)) {
        return errorResponse(res, 'Reminder time is required', 400);
      }

      const validStatus = ['pending', 'completed', 'dismissed'].includes(status) ? status : 'pending';

      const reminder = Reminder.create({
        patientId: req.targetPatientId,
        title: sanitizeString(title),
        description: sanitizeString(description || ''),
        reminderTime: sanitizeString(reminder_time),
        status: validStatus
      });

      logAudit(req.user.id, 'CREATE_REMINDER', 'reminders', reminder.id);

      return successResponse(res, reminder, 'Reminder created', 201);
    } catch (err) {
      console.error('createReminder error:', err);
      return errorResponse(res, 'Failed to create reminder', 500);
    }
  },

  async updateReminder(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const updated = Reminder.update(id, req.targetPatientId, req.body);

      if (!updated) {
        return errorResponse(res, 'Reminder not found', 404);
      }

      logAudit(req.user.id, 'UPDATE_REMINDER', 'reminders', id);

      return successResponse(res, updated, 'Reminder updated');
    } catch (err) {
      console.error('updateReminder error:', err);
      return errorResponse(res, 'Failed to update reminder', 500);
    }
  },

  async deleteReminder(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const deleted = Reminder.delete(id, req.targetPatientId);

      if (!deleted) {
        return errorResponse(res, 'Reminder not found or already deleted', 404);
      }

      logAudit(req.user.id, 'DELETE_REMINDER', 'reminders', id);

      return successResponse(res, null, 'Reminder deleted');
    } catch (err) {
      console.error('deleteReminder error:', err);
      return errorResponse(res, 'Failed to delete reminder', 500);
    }
  }
};

module.exports = remindersController;
