const { getDatabase } = require('../config/database');

const CaregiverFeedback = {
  findAllByPatientId(patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT cf.*, ae.difficulty_category, ae.context as event_context
      FROM caregiver_feedback cf
      LEFT JOIN assistance_events ae ON ae.id = cf.assistance_event_id
      WHERE cf.patient_id = ?
      ORDER BY cf.created_at DESC
    `).all(patientId);
  },

  create({ patientId, assistanceEventId, feedback, correction = null }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO caregiver_feedback (patient_id, assistance_event_id, feedback, correction)
      VALUES (?, ?, ?, ?)
    `).run(patientId, assistanceEventId || null, feedback, correction);

    return db.prepare('SELECT * FROM caregiver_feedback WHERE id = ?').get(result.lastInsertRowid);
  }
};

module.exports = CaregiverFeedback;
