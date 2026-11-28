const { getDatabase } = require('../config/database');

const MemoryConflict = {
  create({ patientId, memoryIdA, memoryIdB = null, conflictType, description, status = 'pending' }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO memory_conflicts (patient_id, memory_id_a, memory_id_b, conflict_type, description, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(patientId, memoryIdA, memoryIdB, conflictType, description, status);

    return this.findById(result.lastInsertRowid, patientId);
  },

  findById(id, patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT mc.*,
             ma.title AS memory_a_title, ma.event_date AS memory_a_date, ma.verification_status AS memory_a_status,
             mb.title AS memory_b_title, mb.event_date AS memory_b_date, mb.verification_status AS memory_b_status
      FROM memory_conflicts mc
      LEFT JOIN memories ma ON mc.memory_id_a = ma.id
      LEFT JOIN memories mb ON mc.memory_id_b = mb.id
      WHERE mc.id = ? AND mc.patient_id = ?
    `).get(id, patientId);
  },

  findByPatientId(patientId, status = null) {
    const db = getDatabase();
    if (status) {
      return db.prepare(`
        SELECT mc.*,
               ma.title AS memory_a_title, ma.event_date AS memory_a_date, ma.verification_status AS memory_a_status,
               mb.title AS memory_b_title, mb.event_date AS memory_b_date, mb.verification_status AS memory_b_status
        FROM memory_conflicts mc
        LEFT JOIN memories ma ON mc.memory_id_a = ma.id
        LEFT JOIN memories mb ON mc.memory_id_b = mb.id
        WHERE mc.patient_id = ? AND mc.status = ?
        ORDER BY mc.created_at DESC
      `).all(patientId, status);
    }

    return db.prepare(`
      SELECT mc.*,
             ma.title AS memory_a_title, ma.event_date AS memory_a_date, ma.verification_status AS memory_a_status,
             mb.title AS memory_b_title, mb.event_date AS memory_b_date, mb.verification_status AS memory_b_status
      FROM memory_conflicts mc
      LEFT JOIN memories ma ON mc.memory_id_a = ma.id
      LEFT JOIN memories mb ON mc.memory_id_b = mb.id
      WHERE mc.patient_id = ?
      ORDER BY mc.created_at DESC
    `).all(patientId);
  },

  resolve(id, patientId, { resolutionNotes, resolvedBy, status = 'resolved' } = {}) {
    const db = getDatabase();
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE memory_conflicts
      SET status = ?, resolution_notes = ?, resolved_by = ?, resolved_at = ?
      WHERE id = ? AND patient_id = ?
    `).run(status, resolutionNotes || 'Resolved by caregiver', resolvedBy || null, now, id, patientId);

    return this.findById(id, patientId);
  },

  dismiss(id, patientId, { notes, resolvedBy } = {}) {
    return this.resolve(id, patientId, { resolutionNotes: notes || 'Dismissed as false positive', resolvedBy, status: 'dismissed' });
  }
};

module.exports = MemoryConflict;
