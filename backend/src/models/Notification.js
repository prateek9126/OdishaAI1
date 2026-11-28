const { getDatabase } = require('../config/database');

const Notification = {
  findAllByPatientId(patientId, options = {}) {
    const db = getDatabase();
    let query = `
      SELECT * FROM notifications
      WHERE patient_id = ?
    `;
    const params = [patientId];

    if (!options.includeDismissed) {
      query += ' AND is_dismissed = 0';
    }

    if (options.unreadOnly) {
      query += ' AND is_read = 0';
    }

    query += ' ORDER BY created_at DESC';

    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);
    }

    return db.prepare(query).all(...params);
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    if (patientId) {
      return db.prepare('SELECT * FROM notifications WHERE id = ? AND patient_id = ?').get(id, patientId);
    }
    return db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
  },

  existsDuplicate(patientId, title, category, withinHours = 12) {
    const db = getDatabase();
    const row = db.prepare(`
      SELECT id FROM notifications
      WHERE patient_id = ? AND title = ? AND category = ?
        AND created_at >= datetime('now', '-' || ? || ' hours')
      LIMIT 1
    `).get(patientId, title, category, withinHours);

    return !!row;
  },

  create({
    patientId,
    title,
    message,
    category = 'system',
    relatedId = null,
    scheduledFor = null
  }) {
    const db = getDatabase();
    const scheduled = scheduledFor || new Date().toISOString();

    const result = db.prepare(`
      INSERT INTO notifications (
        patient_id, title, message, category, related_id, scheduled_for
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(patientId, title, message, category, relatedId, scheduled);

    return this.findById(result.lastInsertRowid);
  },

  markAsRead(id, patientId) {
    const db = getDatabase();
    db.prepare(`
      UPDATE notifications
      SET is_read = 1
      WHERE id = ? AND patient_id = ?
    `).run(id, patientId);

    return this.findById(id, patientId);
  },

  markAllAsRead(patientId) {
    const db = getDatabase();
    const res = db.prepare(`
      UPDATE notifications
      SET is_read = 1
      WHERE patient_id = ? AND is_read = 0
    `).run(patientId);

    return res.changes;
  },

  dismiss(id, patientId) {
    const db = getDatabase();
    db.prepare(`
      UPDATE notifications
      SET is_dismissed = 1
      WHERE id = ? AND patient_id = ?
    `).run(id, patientId);

    return this.findById(id, patientId);
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM notifications WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = Notification;
