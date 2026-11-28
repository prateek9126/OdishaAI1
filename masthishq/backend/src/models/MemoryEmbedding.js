const { getDatabase } = require('../config/database');

const MemoryEmbedding = {
  create({ patient_id, entity_type, entity_id, content, embedding, metadata = {} }) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO memory_embeddings (patient_id, entity_type, entity_id, content, embedding, metadata)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const metaStr = typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
    const embStr = typeof embedding === 'string' ? embedding : JSON.stringify(embedding);

    const result = stmt.run(patient_id, entity_type, entity_id, content, embStr, metaStr);
    return this.findById(result.lastInsertRowid);
  },

  findById(id) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM memory_embeddings WHERE id = ?').get(id);
    if (!row) return null;
    return this._format(row);
  },

  findByEntity(patientId, entityType, entityId) {
    const db = getDatabase();
    const row = db.prepare(`
      SELECT * FROM memory_embeddings 
      WHERE patient_id = ? AND entity_type = ? AND entity_id = ?
    `).get(patientId, entityType, entityId);
    if (!row) return null;
    return this._format(row);
  },

  findAllByPatientId(patientId, entityType = null) {
    const db = getDatabase();
    let query = 'SELECT * FROM memory_embeddings WHERE patient_id = ?';
    const params = [patientId];

    if (entityType) {
      query += ' AND entity_type = ?';
      params.push(entityType);
    }

    const rows = db.prepare(query).all(...params);
    return rows.map(r => this._format(r));
  },

  deleteByEntity(patientId, entityType, entityId) {
    const db = getDatabase();
    return db.prepare(`
      DELETE FROM memory_embeddings 
      WHERE patient_id = ? AND entity_type = ? AND entity_id = ?
    `).run(patientId, entityType, entityId);
  },

  deleteAllByPatientId(patientId) {
    const db = getDatabase();
    return db.prepare('DELETE FROM memory_embeddings WHERE patient_id = ?').run(patientId);
  },

  _format(row) {
    return {
      ...row,
      embedding: typeof row.embedding === 'string' ? JSON.parse(row.embedding) : row.embedding,
      metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata
    };
  }
};

module.exports = MemoryEmbedding;
