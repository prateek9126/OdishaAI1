const { getDatabase } = require('../config/database');

const User = {
  findById(id) {
    const db = getDatabase();
    return db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(id);
  },

  findByEmail(email) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
  },

  create({ name, email, passwordHash, role }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run(name, email, passwordHash, role);

    return this.findById(result.lastInsertRowid);
  },

  delete(id) {
    const db = getDatabase();
    return db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }
};

module.exports = User;
