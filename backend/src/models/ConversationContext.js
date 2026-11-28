const { getDatabase } = require('../config/database');

const ConversationContext = {
  getActive(patientId) {
    const db = getDatabase();
    const row = db.prepare(`
      SELECT * FROM conversation_contexts
      WHERE patient_id = ?
        AND (expires_at IS NULL OR expires_at > datetime('now'))
      ORDER BY updated_at DESC
      LIMIT 1
    `).get(patientId);

    if (!row) return null;
    return {
      ...row,
      context_metadata: row.context_metadata ? (typeof row.context_metadata === 'string' ? JSON.parse(row.context_metadata) : row.context_metadata) : {}
    };
  },

  updateContext({
    patientId,
    activeEntityType = null,
    activeEntityId = null,
    activeEntityName = null,
    lastQuery = null,
    lastResponse = null,
    contextMetadata = {},
    ttlMinutes = 30
  }) {
    const db = getDatabase();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);

    const existing = db.prepare('SELECT id FROM conversation_contexts WHERE patient_id = ?').get(patientId);

    if (existing) {
      db.prepare(`
        UPDATE conversation_contexts
        SET active_entity_type = COALESCE(?, active_entity_type),
            active_entity_id = COALESCE(?, active_entity_id),
            active_entity_name = COALESCE(?, active_entity_name),
            last_query = COALESCE(?, last_query),
            last_response = COALESCE(?, last_response),
            context_metadata = ?,
            expires_at = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(
        activeEntityType,
        activeEntityId,
        activeEntityName,
        lastQuery,
        lastResponse,
        typeof contextMetadata === 'string' ? contextMetadata : JSON.stringify(contextMetadata),
        expiresAt,
        existing.id
      );
      return this.getActive(patientId);
    } else {
      const result = db.prepare(`
        INSERT INTO conversation_contexts (
          patient_id, active_entity_type, active_entity_id, active_entity_name,
          last_query, last_response, context_metadata, expires_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        patientId,
        activeEntityType,
        activeEntityId,
        activeEntityName,
        lastQuery,
        lastResponse,
        typeof contextMetadata === 'string' ? contextMetadata : JSON.stringify(contextMetadata),
        expiresAt
      );
      return this.getActive(patientId);
    }
  },

  clearContext(patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM conversation_contexts WHERE patient_id = ?').run(patientId);
    return result.changes > 0;
  }
};

module.exports = ConversationContext;
