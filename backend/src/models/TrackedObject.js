const { getDatabase } = require('../config/database');

const TrackedObject = {
  findAllByPatientId(patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM objects
      WHERE patient_id = ?
      ORDER BY last_seen_at DESC
    `).all(patientId);
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    if (patientId) {
      return db.prepare('SELECT * FROM objects WHERE id = ? AND patient_id = ?').get(id, patientId);
    }
    return db.prepare('SELECT * FROM objects WHERE id = ?').get(id);
  },

  findByName(patientId, objectName) {
    const db = getDatabase();
    const cleanName = (objectName || '').trim();
    return db.prepare(`
      SELECT * FROM objects
      WHERE patient_id = ? AND (
        LOWER(object_name) = LOWER(?) OR
        LOWER(object_name) LIKE LOWER(?) OR
        LOWER(?) LIKE ('%' || LOWER(object_name) || '%')
      )
      ORDER BY last_seen_at DESC
      LIMIT 1
    `).get(patientId, cleanName, `%${cleanName}%`, cleanName);
  },

  create(data) {
    const db = getDatabase();
    const patientId = data.patientId || data.patient_id;
    const objectName = data.objectName || data.object_name;
    const description = data.description || '';
    const currentLocation = data.currentLocation || data.current_location;
    const reminders = data.reminders || '';

    const result = db.prepare(`
      INSERT INTO objects (patient_id, object_name, description, current_location, reminders, last_seen_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
    `).run(patientId, objectName, description, currentLocation, reminders);

    const newObjId = result.lastInsertRowid;

    // Initial location history entry
    db.prepare(`
      INSERT INTO object_history (object_id, location, source_type)
      VALUES (?, ?, 'manual_entry')
    `).run(newObjId, currentLocation);

    return this.findById(newObjId);
  },

  update(id, patientIdOrFields, maybeFields) {
    const db = getDatabase();
    let patientId = null;
    let fields = null;

    if (maybeFields !== undefined) {
      patientId = patientIdOrFields;
      fields = maybeFields;
    } else {
      fields = patientIdOrFields;
    }

    const current = this.findById(id, patientId);
    if (!current) return null;

    const objectName = fields.object_name !== undefined ? fields.object_name : current.object_name;
    const description = fields.description !== undefined ? fields.description : current.description;
    const currentLocation = fields.current_location !== undefined ? fields.current_location : current.current_location;
    const reminders = fields.reminders !== undefined ? fields.reminders : current.reminders;

    const locationChanged = fields.current_location && fields.current_location !== current.current_location;

    if (patientId) {
      db.prepare(`
        UPDATE objects
        SET object_name = ?, description = ?, current_location = ?, reminders = ?, last_seen_at = datetime('now')
        WHERE id = ? AND patient_id = ?
      `).run(objectName, description, currentLocation, reminders, id, patientId);
    } else {
      db.prepare(`
        UPDATE objects
        SET object_name = ?, description = ?, current_location = ?, reminders = ?, last_seen_at = datetime('now')
        WHERE id = ?
      `).run(objectName, description, currentLocation, reminders, id);
    }

    // If location changed, record history entry
    if (locationChanged) {
      this.addHistory(id, currentLocation, fields.source_type || 'manual_entry');
    }

    return this.findById(id, patientId);
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM objects WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  },

  getHistory(objectId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM object_history
      WHERE object_id = ?
      ORDER BY recorded_at DESC, id DESC
    `).all(objectId);
  },

  addHistory(objectId, locationOrObj, maybeSourceType = 'manual_entry') {
    const db = getDatabase();
    let location = locationOrObj;
    let sourceType = maybeSourceType;

    if (typeof locationOrObj === 'object' && locationOrObj !== null) {
      location = locationOrObj.location;
      sourceType = locationOrObj.source_type || 'manual_entry';
    }

    const result = db.prepare(`
      INSERT INTO object_history (object_id, location, recorded_at, source_type)
      VALUES (?, ?, datetime('now'), ?)
    `).run(objectId, location, sourceType);

    // Update object's current_location and last_seen_at
    db.prepare(`
      UPDATE objects
      SET current_location = ?, last_seen_at = datetime('now')
      WHERE id = ?
    `).run(location, objectId);

    return db.prepare('SELECT * FROM object_history WHERE id = ?').get(result.lastInsertRowid);
  }
};

module.exports = TrackedObject;
