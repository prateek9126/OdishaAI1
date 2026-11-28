const { getDatabase } = require('../config/database');

const SmartReminder = {
  findAllByPatientId(patientId, options = {}) {
    const db = getDatabase();
    let query = `
      SELECT sr.*, m.title as linked_memory_title
      FROM smart_reminders sr
      LEFT JOIN memories m ON sr.linked_memory_id = m.id
      WHERE sr.patient_id = ?
    `;
    const params = [patientId];

    if (options.status) {
      query += ' AND sr.status = ?';
      params.push(options.status);
    }

    query += ' ORDER BY sr.scheduled_time ASC';
    const rows = db.prepare(query).all(...params);
    return rows.map(sr => ({
      ...sr,
      reminder_time: sr.scheduled_time,
      category: sr.reminder_type
    }));
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    let row;
    if (patientId) {
      row = db.prepare(`
        SELECT sr.*, m.title as linked_memory_title
        FROM smart_reminders sr
        LEFT JOIN memories m ON sr.linked_memory_id = m.id
        WHERE sr.id = ? AND sr.patient_id = ?
      `).get(id, patientId);
    } else {
      row = db.prepare(`
        SELECT sr.*, m.title as linked_memory_title
        FROM smart_reminders sr
        LEFT JOIN memories m ON sr.linked_memory_id = m.id
        WHERE sr.id = ?
      `).get(id);
    }
    if (!row) return null;
    return {
      ...row,
      reminder_time: row.scheduled_time,
      category: row.reminder_type
    };
  },

  create({
    patientId,
    title,
    description = '',
    reminderType = 'scheduled',
    scheduledTime,
    status = 'pending',
    linkedMemoryId = null,
    isRecurring = 0,
    createdByRole = 'patient'
  }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO smart_reminders (
        patient_id, title, description, reminder_type,
        scheduled_time, status, linked_memory_id, is_recurring, created_by_role
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      title,
      description,
      reminderType,
      scheduledTime,
      status,
      linkedMemoryId,
      isRecurring ? 1 : 0,
      createdByRole
    );

    return this.findById(result.lastInsertRowid);
  },

  update(id, patientId, fields) {
    const db = getDatabase();
    const current = this.findById(id, patientId);
    if (!current) return null;

    const title = fields.title !== undefined ? fields.title : current.title;
    const description = fields.description !== undefined ? fields.description : current.description;
    const reminderType = fields.reminder_type !== undefined ? fields.reminder_type : current.reminder_type;
    const scheduledTime = fields.scheduled_time !== undefined ? fields.scheduled_time : current.scheduled_time;
    const status = fields.status !== undefined ? fields.status : current.status;
    const linkedMemoryId = fields.linked_memory_id !== undefined ? fields.linked_memory_id : current.linked_memory_id;
    const isRecurring = fields.is_recurring !== undefined ? (fields.is_recurring ? 1 : 0) : current.is_recurring;

    db.prepare(`
      UPDATE smart_reminders
      SET title = ?, description = ?, reminder_type = ?, scheduled_time = ?,
          status = ?, linked_memory_id = ?, is_recurring = ?
      WHERE id = ? AND patient_id = ?
    `).run(
      title,
      description,
      reminderType,
      scheduledTime,
      status,
      linkedMemoryId,
      isRecurring,
      id,
      patientId
    );

    return this.findById(id, patientId);
  },

  dismiss(id, patientId) {
    return this.update(id, patientId, { status: 'dismissed' });
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM smart_reminders WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = SmartReminder;
