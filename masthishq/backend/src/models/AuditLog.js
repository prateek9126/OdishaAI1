const { getDatabase } = require('../config/database');

const AuditLog = {
  findAllByUserId(userId, limit = 50) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM audit_logs
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `).all(userId, limit);
  },

  findByResource(resourceType, resourceId, limit = 50) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM audit_logs
      WHERE resource_type = ? AND resource_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `).all(resourceType, String(resourceId), limit);
  },

  create({ userId, action, resourceType, resourceId }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO audit_logs (user_id, action, resource_type, resource_id)
      VALUES (?, ?, ?, ?)
    `).run(userId || null, action, resourceType, String(resourceId || ''));

    return db.prepare('SELECT * FROM audit_logs WHERE id = ?').get(result.lastInsertRowid);
  },

  log(data) {
    return this.create(data);
  }
};

module.exports = AuditLog;
