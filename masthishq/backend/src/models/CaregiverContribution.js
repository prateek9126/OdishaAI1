const { getDatabase } = require('../config/database');

const CaregiverContribution = {
  findAllByPatientId(patientId, limit = 50) {
    const db = getDatabase();
    return db.prepare(`
      SELECT cc.*, u.name as caregiver_name, u.email as caregiver_email
      FROM caregiver_contributions cc
      JOIN users u ON cc.caregiver_id = u.id
      WHERE cc.patient_id = ?
      ORDER BY cc.created_at DESC
      LIMIT ?
    `).all(patientId, limit);
  },

  findAllByCaregiverId(caregiverId, limit = 50) {
    const db = getDatabase();
    return db.prepare(`
      SELECT cc.*, u.name as patient_name
      FROM caregiver_contributions cc
      JOIN users u ON cc.patient_id = u.id
      WHERE cc.caregiver_id = ?
      ORDER BY cc.created_at DESC
      LIMIT ?
    `).all(caregiverId, limit);
  },

  findById(id) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM caregiver_contributions WHERE id = ?').get(id);
  },

  create({ caregiverId, patientId, contributionType, itemId = null, details = '' }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO caregiver_contributions (
        caregiver_id, patient_id, contribution_type, item_id, details
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(caregiverId, patientId, contributionType, itemId, details);

    return this.findById(result.lastInsertRowid);
  }
};

module.exports = CaregiverContribution;
