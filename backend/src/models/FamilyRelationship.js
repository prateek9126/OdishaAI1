const { getDatabase } = require('../config/database');

const FamilyRelationship = {
  /**
   * Find all family relationships for a patient, joined with person information
   */
  findByPatientId(patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT 
        fr.*,
        p1.name as person_a_name,
        p1.relationship as person_a_patient_relationship,
        p1.photo_url as person_a_photo_url,
        p1.generation as person_a_generation,
        p1.verification_status as person_a_verification,
        p2.name as person_b_name,
        p2.relationship as person_b_patient_relationship,
        p2.photo_url as person_b_photo_url,
        p2.generation as person_b_generation,
        p2.verification_status as person_b_verification
      FROM family_relationships fr
      JOIN people p1 ON fr.person_id_a = p1.id
      JOIN people p2 ON fr.person_id_b = p2.id
      WHERE fr.patient_id = ?
      ORDER BY fr.generation_offset ASC, fr.created_at ASC
    `).all(patientId);
  },

  /**
   * Find a specific relationship by ID and patient ID
   */
  findById(id, patientId = null) {
    const db = getDatabase();
    if (patientId) {
      return db.prepare(`
        SELECT fr.*,
          p1.name as person_a_name, p2.name as person_b_name
        FROM family_relationships fr
        JOIN people p1 ON fr.person_id_a = p1.id
        JOIN people p2 ON fr.person_id_b = p2.id
        WHERE fr.id = ? AND fr.patient_id = ?
      `).get(id, patientId);
    }
    return db.prepare('SELECT * FROM family_relationships WHERE id = ?').get(id);
  },

  /**
   * Find all relationships involving a specific person
   */
  findByPersonId(personId, patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT 
        fr.*,
        p1.name as person_a_name,
        p1.relationship as person_a_rel,
        p1.photo_url as person_a_photo,
        p2.name as person_b_name,
        p2.relationship as person_b_rel,
        p2.photo_url as person_b_photo
      FROM family_relationships fr
      JOIN people p1 ON fr.person_id_a = p1.id
      JOIN people p2 ON fr.person_id_b = p2.id
      WHERE fr.patient_id = ? AND (fr.person_id_a = ? OR fr.person_id_b = ?)
      ORDER BY fr.created_at ASC
    `).all(patientId, personId, personId);
  },

  /**
   * Create a new family relationship (idempotent / prevents duplicates)
   */
  create({ patientId, personIdA, personIdB, relationshipType, relationLabel, generationOffset = 0, notes = '' }) {
    const db = getDatabase();

    // Check for existing relationship between the same two people
    const existing = db.prepare(`
      SELECT * FROM family_relationships
      WHERE patient_id = ? AND (
        (person_id_a = ? AND person_id_b = ?) OR
        (person_id_a = ? AND person_id_b = ?)
      )
    `).get(patientId, personIdA, personIdB, personIdB, personIdA);

    if (existing) {
      // Update existing relationship
      db.prepare(`
        UPDATE family_relationships
        SET relationship_type = ?, relation_label = ?, generation_offset = ?, notes = ?
        WHERE id = ?
      `).run(relationshipType, relationLabel, generationOffset, notes, existing.id);
      return this.findById(existing.id, patientId);
    }

    const result = db.prepare(`
      INSERT INTO family_relationships (
        patient_id, person_id_a, person_id_b, relationship_type, relation_label, generation_offset, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(patientId, personIdA, personIdB, relationshipType, relationLabel, generationOffset, notes);

    return this.findById(result.lastInsertRowid, patientId);
  },

  /**
   * Update an existing family relationship
   */
  update(id, patientId, fields) {
    const db = getDatabase();
    const current = this.findById(id, patientId);
    if (!current) return null;

    const relationshipType = fields.relationship_type !== undefined ? fields.relationship_type : current.relationship_type;
    const relationLabel = fields.relation_label !== undefined ? fields.relation_label : current.relation_label;
    const generationOffset = fields.generation_offset !== undefined ? fields.generation_offset : current.generation_offset;
    const notes = fields.notes !== undefined ? fields.notes : current.notes;

    db.prepare(`
      UPDATE family_relationships
      SET relationship_type = ?, relation_label = ?, generation_offset = ?, notes = ?
      WHERE id = ? AND patient_id = ?
    `).run(relationshipType, relationLabel, generationOffset, notes, id, patientId);

    return this.findById(id, patientId);
  },

  /**
   * Delete a relationship
   */
  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM family_relationships WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = FamilyRelationship;
