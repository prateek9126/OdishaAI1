const Notification = require('../models/Notification');
const { sendSuccess, sendError } = require('../utils/response');

const notificationsController = {
  getAll(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const unreadOnly = req.query.unread_only === 'true';
      const includeDismissed = req.query.include_dismissed === 'true';
      const limit = parseInt(req.query.limit, 10) || 50;

      const notifications = Notification.findAllByPatientId(patientId, {
        unreadOnly,
        includeDismissed,
        limit
      });

      return sendSuccess(res, notifications, 'Notifications retrieved');
    } catch (err) {
      next(err);
    }
  },

  create(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { title, message, category, related_id, scheduled_for } = req.body;

      if (!title || !message) {
        return sendError(res, 'Title and message are required', 400);
      }

      const notification = Notification.create({
        patientId,
        title: title.trim(),
        message: message.trim(),
        category: category || 'system',
        relatedId: related_id || null,
        scheduledFor: scheduled_for || null
      });

      return sendSuccess(res, notification, 'Notification created successfully', 201);
    } catch (err) {
      next(err);
    }
  },

  markRead(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const notification = Notification.markAsRead(req.params.id, patientId);
      if (!notification) {
        return sendError(res, 'Notification not found', 404);
      }
      return sendSuccess(res, notification, 'Notification marked as read');
    } catch (err) {
      next(err);
    }
  },

  markAllRead(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const count = Notification.markAllAsRead(patientId);
      return sendSuccess(res, { count }, 'All notifications marked as read');
    } catch (err) {
      next(err);
    }
  },

  dismiss(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const notification = Notification.dismiss(req.params.id, patientId);
      if (!notification) {
        return sendError(res, 'Notification not found', 404);
      }
      return sendSuccess(res, notification, 'Notification dismissed');
    } catch (err) {
      next(err);
    }
  },

  delete(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const success = Notification.delete(req.params.id, patientId);
      if (!success) {
        return sendError(res, 'Notification not found', 404);
      }
      return sendSuccess(res, { id: req.params.id }, 'Notification deleted');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = notificationsController;
