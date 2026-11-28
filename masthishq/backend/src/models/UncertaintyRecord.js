const { getDatabase } = require('../config/database');

const UncertaintyRecord = {
  findAllByPatientId(patientId, options = {}) {
    const db = getDatabase();
    let query = `
      SELECT * FROM uncertainty_records
      WHERE patient_id = ?
    `;
    const params = [patientId];

    if (options.status) {
      query += ' AND resolution_status = ?';
      params.push(options.status);
    } else if (options.pendingOnly) {
      query += " AND resolution_status = 'pending'";
    }

    if (options.uncertaintyType) {
      query += ' AND uncertainty_type = ?';
      params.push(options.uncertaintyType);
    }

    query += ' ORDER BY created_at DESC';
    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);
    }

    const rows = db.prepare(query).all(...params);
    return rows.map(r => ({
      ...r,
      status: r.resolution_status,
      candidates: r.candidates ? (typeof r.candidates === 'string' ? JSON.parse(r.candidates) : r.candidates) : []
    }));
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    let query = 'SELECT * FROM uncertainty_records WHERE id = ?';
    const params = [id];
    if (patientId) {
      query += ' AND patient_id = ?';
      params.push(patientId);
    }
    const row = db.prepare(query).get(...params);
    if (!row) return null;
    return {
      ...row,
      status: row.resolution_status,
      candidates: row.candidates ? (typeof row.candidates === 'string' ? JSON.parse(row.candidates) : row.candidates) : []
    };
  },

  create({
    patientId,
    uncertaintyType,
    queryOrContext,
    details,
    clarificationPrompt = null,
    candidates = []
  }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO uncertainty_records (
        patient_id, uncertainty_type, query_or_context, details,
        clarification_prompt, candidates
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      uncertaintyType,
      queryOrContext,
      details,
      clarificationPrompt,
      typeof candidates === 'string' ? candidates : JSON.stringify(candidates)
    );

    return this.findById(result.lastInsertRowid);
  },

  resolve(id, patientId, { status = 'resolved_by_caregiver', notes = '' }) {
    const db = getDatabase();
    const result = db.prepare(`
      UPDATE uncertainty_records
      SET resolution_status = ?,
          resolution_notes = ?,
          resolved_at = datetime('now')
      WHERE id = ? AND patient_id = ?
    `).run(status, notes, id, patientId);

    return result.changes > 0 ? this.findById(id, patientId) : null;
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM uncertainty_records WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = UncertaintyRecord;
