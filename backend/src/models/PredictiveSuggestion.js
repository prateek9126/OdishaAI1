const { getDatabase } = require('../config/database');

const PredictiveSuggestion = {
  findAllByPatientId(patientId, options = {}) {
    const db = getDatabase();
    let query = `
      SELECT ps.*, m.title as suggested_memory_title, m.category as suggested_memory_category
      FROM predictive_suggestions ps
      LEFT JOIN memories m ON ps.suggested_memory_id = m.id
      WHERE ps.patient_id = ?
    `;
    const params = [patientId];

    if (options.activeOnly) {
      query += ` AND ps.is_dismissed = 0 AND (ps.expires_at IS NULL OR ps.expires_at > datetime('now'))`;
    }

    if (options.suggestionType) {
      query += ' AND ps.suggestion_type = ?';
      params.push(options.suggestionType);
    }

    query += ' ORDER BY ps.created_at DESC';
    if (options.limit) {
      query += ' LIMIT ?';
      params.push(options.limit);
    }

    const rows = db.prepare(query).all(...params);
    return rows.map(r => ({
      ...r,
      context_data: r.context_data ? (typeof r.context_data === 'string' ? JSON.parse(r.context_data) : r.context_data) : {}
    }));
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    let query = `
      SELECT ps.*, m.title as suggested_memory_title, m.category as suggested_memory_category
      FROM predictive_suggestions ps
      LEFT JOIN memories m ON ps.suggested_memory_id = m.id
      WHERE ps.id = ?
    `;
    const params = [id];
    if (patientId) {
      query += ' AND ps.patient_id = ?';
      params.push(patientId);
    }
    const row = db.prepare(query).get(...params);
    if (!row) return null;
    return {
      ...row,
      context_data: row.context_data ? (typeof row.context_data === 'string' ? JSON.parse(row.context_data) : row.context_data) : {}
    };
  },

  create({
    patientId,
    suggestionType,
    title,
    message,
    contextData = {},
    suggestedMemoryId = null,
    expiresAt = null
  }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO predictive_suggestions (
        patient_id, suggestion_type, title, message,
        context_data, suggested_memory_id, expires_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      suggestionType,
      title,
      message,
      typeof contextData === 'string' ? contextData : JSON.stringify(contextData),
      suggestedMemoryId || null,
      expiresAt || null
    );

    return this.findById(result.lastInsertRowid);
  },

  dismiss(id, patientId) {
    const db = getDatabase();
    const result = db.prepare(`
      UPDATE predictive_suggestions
      SET is_dismissed = 1
      WHERE id = ? AND patient_id = ?
    `).run(id, patientId);
    return result.changes > 0;
  },

  accept(id, patientId) {
    const db = getDatabase();
    const result = db.prepare(`
      UPDATE predictive_suggestions
      SET is_accepted = 1, is_dismissed = 1
      WHERE id = ? AND patient_id = ?
    `).run(id, patientId);
    return result.changes > 0;
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare(`
      DELETE FROM predictive_suggestions
      WHERE id = ? AND patient_id = ?
    `).run(id, patientId);
    return result.changes > 0;
  },

  existsSimilar(patientId, suggestionType, title, withinHours = 12) {
    const db = getDatabase();
    const row = db.prepare(`
      SELECT id FROM predictive_suggestions
      WHERE patient_id = ? AND suggestion_type = ? AND title = ?
        AND created_at >= datetime('now', '-' || ? || ' hours')
      LIMIT 1
    `).get(patientId, suggestionType, title, withinHours);
    return !!row;
  }
};

module.exports = PredictiveSuggestion;
