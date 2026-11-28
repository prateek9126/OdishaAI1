const { getDatabase } = require('../config/database');

const AssistanceEvent = {
  findAllByPatientId(patientId, limit = 50, category = null) {
    const db = getDatabase();
    let query = `
      SELECT ae.*, cf.feedback as caregiver_feedback, cf.correction as caregiver_correction, cf.created_at as feedback_time
      FROM assistance_events ae
      LEFT JOIN caregiver_feedback cf ON cf.assistance_event_id = ae.id
      WHERE ae.patient_id = ?
    `;
    const params = [patientId];

    if (category) {
      query += ' AND ae.difficulty_category = ?';
      params.push(category);
    }

    query += ' ORDER BY ae.created_at DESC LIMIT ?';
    params.push(limit);

    return db.prepare(query).all(...params);
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    if (patientId) {
      return db.prepare(`
        SELECT ae.*, cf.feedback as caregiver_feedback, cf.correction as caregiver_correction
        FROM assistance_events ae
        LEFT JOIN caregiver_feedback cf ON cf.assistance_event_id = ae.id
        WHERE ae.id = ? AND ae.patient_id = ?
      `).get(id, patientId);
    }
    return db.prepare('SELECT * FROM assistance_events WHERE id = ?').get(id);
  },

  create({ patientId, difficultyCategory, context, assistanceLevel = 3, outcome = 'resolved' }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO assistance_events (patient_id, difficulty_category, context, assistance_level, outcome)
      VALUES (?, ?, ?, ?, ?)
    `).run(patientId, difficultyCategory, context, assistanceLevel, outcome);

    return this.findById(result.lastInsertRowid);
  },

  getCategoryFrequency(patientId, days = 7) {
    const db = getDatabase();
    return db.prepare(`
      SELECT difficulty_category, COUNT(*) as count
      FROM assistance_events
      WHERE patient_id = ? AND created_at >= datetime('now', '-' || ? || ' days')
      GROUP BY difficulty_category
      ORDER BY count DESC
    `).all(patientId, days);
  }
};

module.exports = AssistanceEvent;
