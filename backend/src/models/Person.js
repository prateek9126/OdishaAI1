const { getDatabase } = require('../config/database');

const Person = {
  findAllByPatientId(patientId, search = null) {
    const db = getDatabase();
    if (search) {
      const term = `%${search}%`;
      return db.prepare(`
        SELECT * FROM people
        WHERE patient_id = ? AND (name LIKE ? OR relationship LIKE ? OR notes LIKE ?)
        ORDER BY created_at DESC
      `).all(patientId, term, term, term);
    }

    return db.prepare(`
      SELECT * FROM people
      WHERE patient_id = ?
      ORDER BY created_at DESC
    `).all(patientId);
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    if (patientId) {
      return db.prepare('SELECT * FROM people WHERE id = ? AND patient_id = ?').get(id, patientId);
    }
    return db.prepare('SELECT * FROM people WHERE id = ?').get(id);
  },

  create({ patientId, name, relationship, description = '', phone = '', lastInteraction = '', notes = '', verificationStatus = 'unverified', photoUrl = null, generation = 0, isFamily = 1, birthDate = null }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO people (patient_id, name, relationship, description, phone, last_interaction, notes, verification_status, photo_url, generation, is_family, birth_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(patientId, name, relationship, description, phone, lastInteraction, notes, verificationStatus, photoUrl, generation, isFamily, birthDate);

    return this.findById(result.lastInsertRowid);
  },

  update(id, patientId, fields) {
    const db = getDatabase();
    const current = this.findById(id, patientId);
    if (!current) return null;

    const name = fields.name !== undefined ? fields.name : current.name;
    const relationship = fields.relationship !== undefined ? fields.relationship : current.relationship;
    const description = fields.description !== undefined ? fields.description : current.description;
    const phone = fields.phone !== undefined ? fields.phone : current.phone;
    const lastInteraction = fields.last_interaction !== undefined ? fields.last_interaction : current.last_interaction;
    const notes = fields.notes !== undefined ? fields.notes : current.notes;
    const verificationStatus = fields.verification_status !== undefined ? fields.verification_status : current.verification_status;
    const photoUrl = fields.photo_url !== undefined ? fields.photo_url : current.photo_url;
    const generation = fields.generation !== undefined ? fields.generation : current.generation;
    const isFamily = fields.is_family !== undefined ? fields.is_family : current.is_family;
    const birthDate = fields.birth_date !== undefined ? fields.birth_date : current.birth_date;

    db.prepare(`
      UPDATE people
      SET name = ?, relationship = ?, description = ?, phone = ?, last_interaction = ?, notes = ?, verification_status = ?, photo_url = ?, generation = ?, is_family = ?, birth_date = ?
      WHERE id = ? AND patient_id = ?
    `).run(name, relationship, description, phone, lastInteraction, notes, verificationStatus, photoUrl, generation, isFamily, birthDate, id, patientId);

    return this.findById(id, patientId);
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM people WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = Person;
