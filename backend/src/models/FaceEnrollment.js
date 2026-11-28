const { getDatabase } = require('../config/database');

const FaceEnrollment = {
  create({ person_id, feature_vector, confidence_threshold = 0.75, consent_obtained = 1 }) {
    const db = getDatabase();
    const vecStr = typeof feature_vector === 'string' ? feature_vector : JSON.stringify(feature_vector);
    
    // Upsert enrollment for this person
    const stmt = db.prepare(`
      INSERT INTO face_enrollments (person_id, feature_vector, confidence_threshold, consent_obtained)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(person_id) DO UPDATE SET
        feature_vector = excluded.feature_vector,
        confidence_threshold = excluded.confidence_threshold,
        consent_obtained = excluded.consent_obtained,
        created_at = CURRENT_TIMESTAMP
    `);
    stmt.run(person_id, vecStr, confidence_threshold, consent_obtained ? 1 : 0);
    return this.findByPersonId(person_id);
  },

  findByPersonId(personId) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM face_enrollments WHERE person_id = ?').get(personId);
    if (!row) return null;
    return this._format(row);
  },

  findAllByPatientId(patientId) {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT f.*, p.name, p.relationship, p.verification_status, p.patient_id
      FROM face_enrollments f
      JOIN people p ON f.person_id = p.id
      WHERE p.patient_id = ?
    `).all(patientId);
    return rows.map(r => this._format(r));
  },

  deleteByPersonId(personId) {
    const db = getDatabase();
    return db.prepare('DELETE FROM face_enrollments WHERE person_id = ?').run(personId);
  },

  _format(row) {
    return {
      ...row,
      feature_vector: typeof row.feature_vector === 'string' ? JSON.parse(row.feature_vector) : row.feature_vector,
      consent_obtained: Boolean(row.consent_obtained)
    };
  }
};

module.exports = FaceEnrollment;
