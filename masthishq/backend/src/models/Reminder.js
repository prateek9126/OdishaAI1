const { getDatabase } = require('../config/database');

const Reminder = {
  findAllByPatientId(patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM reminders
      WHERE patient_id = ?
      ORDER BY reminder_time ASC
    `).all(patientId);
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    if (patientId) {
      return db.prepare('SELECT * FROM reminders WHERE id = ? AND patient_id = ?').get(id, patientId);
    }
    return db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
  },

  create({ patientId, title, description = '', reminderTime, status = 'pending' }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO reminders (patient_id, title, description, reminder_time, status)
      VALUES (?, ?, ?, ?, ?)
    `).run(patientId, title, description, reminderTime, status);

    return this.findById(result.lastInsertRowid);
  },

  update(id, patientId, fields) {
    const db = getDatabase();
    const current = this.findById(id, patientId);
    if (!current) return null;

    const title = fields.title !== undefined ? fields.title : current.title;
    const description = fields.description !== undefined ? fields.description : current.description;
    const reminderTime = fields.reminder_time !== undefined ? fields.reminder_time : current.reminder_time;
    const status = fields.status !== undefined ? fields.status : current.status;

    db.prepare(`
      UPDATE reminders
      SET title = ?, description = ?, reminder_time = ?, status = ?
      WHERE id = ? AND patient_id = ?
    `).run(title, description, reminderTime, status, id, patientId);

    return this.findById(id, patientId);
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM reminders WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = Reminder;
