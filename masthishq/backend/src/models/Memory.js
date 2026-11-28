const { getDatabase } = require('../config/database');

function parseMemory(row) {
  if (!row) return null;
  const memory = { ...row };

  try {
    memory.people_linked = memory.people_linked ? JSON.parse(memory.people_linked) : [];
  } catch (e) {
    memory.people_linked = [];
  }

  try {
    memory.objects_linked = memory.objects_linked ? JSON.parse(memory.objects_linked) : [];
  } catch (e) {
    memory.objects_linked = [];
  }

  try {
    memory.locations_linked = memory.locations_linked ? JSON.parse(memory.locations_linked) : [];
  } catch (e) {
    memory.locations_linked = [];
  }

  try {
    memory.correction_history = memory.correction_history ? JSON.parse(memory.correction_history) : [];
  } catch (e) {
    memory.correction_history = [];
  }

  return memory;
}

const Memory = {
  findAllByPatientId(patientId, filters = {}) {
    const db = getDatabase();
    let query = 'SELECT * FROM memories WHERE patient_id = ?';
    const params = [patientId];

    if (filters.category && filters.category !== 'all') {
      query += ' AND category = ?';
      params.push(filters.category);
    }

    if (filters.verification_status && filters.verification_status !== 'all') {
      query += ' AND verification_status = ?';
      params.push(filters.verification_status);
    }

    if (filters.search) {
      const term = `%${filters.search}%`;
      query += ' AND (title LIKE ? OR description LIKE ? OR source_reference LIKE ? OR people_linked LIKE ?)';
      params.push(term, term, term, term);
    }

    query += ' ORDER BY created_at DESC';

    const rows = db.prepare(query).all(...params);
    return rows.map(parseMemory);
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    let row;
    if (patientId) {
      row = db.prepare('SELECT * FROM memories WHERE id = ? AND patient_id = ?').get(id, patientId);
    } else {
      row = db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
    }
    return parseMemory(row);
  },

  search(patientId, keyword) {
    const db = getDatabase();
    const term = `%${keyword}%`;
    const rows = db.prepare(`
      SELECT * FROM memories
      WHERE patient_id = ? AND (title LIKE ? OR description LIKE ? OR source_reference LIKE ? OR people_linked LIKE ?)
      ORDER BY created_at DESC
    `).all(patientId, term, term, term, term);

    return rows.map(parseMemory);
  },

  findByPersonName(patientId, name) {
    return this.search(patientId, name);
  },

  create({
    patientId,
    title,
    description,
    category,
    eventDate = null,
    sourceType = 'patient_report',
    sourceReference = null,
    peopleLinked = [],
    objectsLinked = [],
    locationsLinked = [],
    mediaUrl = null,
    mediaType = null,
    aiExtractedNotes = null,
    verificationStatus = 'unverified',
    correctionHistory = []
  }) {
    const db = getDatabase();
    const peopleJson = JSON.stringify(peopleLinked);
    const objectsJson = JSON.stringify(objectsLinked);
    const locationsJson = JSON.stringify(locationsLinked);
    const historyJson = JSON.stringify(correctionHistory);

    const result = db.prepare(`
      INSERT INTO memories (
        patient_id, title, description, category, event_date, source_type, source_reference, 
        people_linked, objects_linked, locations_linked, media_url, media_type, ai_extracted_notes,
        verification_status, correction_history
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId, title, description, category, eventDate, sourceType, sourceReference,
      peopleJson, objectsJson, locationsJson, mediaUrl, mediaType, aiExtractedNotes,
      verificationStatus, historyJson
    );

    return this.findById(result.lastInsertRowid);
  },

  update(id, patientId, fields, editorRole = 'patient', editorName = 'User') {
    const db = getDatabase();
    const current = this.findById(id, patientId);
    if (!current) return null;

    // Track correction in history
    const history = [...(current.correction_history || [])];
    const changes = {};

    ['title', 'description', 'category', 'event_date', 'source_type', 'source_reference', 'verification_status'].forEach(field => {
      if (fields[field] !== undefined && fields[field] !== current[field]) {
        changes[field] = {
          from: current[field],
          to: fields[field]
        };
      }
    });

    if (Object.keys(changes).length > 0) {
      history.push({
        timestamp: new Date().toISOString(),
        editor_role: editorRole,
        editor_name: editorName,
        changes
      });
    }

    const title = fields.title !== undefined ? fields.title : current.title;
    const description = fields.description !== undefined ? fields.description : current.description;
    const category = fields.category !== undefined ? fields.category : current.category;
    const eventDate = fields.event_date !== undefined ? fields.event_date : current.event_date;
    const sourceType = fields.source_type !== undefined ? fields.source_type : current.source_type;
    const sourceReference = fields.source_reference !== undefined ? fields.source_reference : current.source_reference;
    const peopleLinked = fields.people_linked !== undefined ? JSON.stringify(fields.people_linked) : JSON.stringify(current.people_linked);
    const objectsLinked = fields.objects_linked !== undefined ? JSON.stringify(fields.objects_linked) : JSON.stringify(current.objects_linked || []);
    const locationsLinked = fields.locations_linked !== undefined ? JSON.stringify(fields.locations_linked) : JSON.stringify(current.locations_linked || []);
    const mediaUrl = fields.media_url !== undefined ? fields.media_url : current.media_url;
    const mediaType = fields.media_type !== undefined ? fields.media_type : current.media_type;
    const aiExtractedNotes = fields.ai_extracted_notes !== undefined ? fields.ai_extracted_notes : current.ai_extracted_notes;
    const verificationStatus = fields.verification_status !== undefined ? fields.verification_status : current.verification_status;
    const historyJson = JSON.stringify(history);

    db.prepare(`
      UPDATE memories
      SET title = ?, description = ?, category = ?, event_date = ?, source_type = ?, source_reference = ?, 
          people_linked = ?, objects_linked = ?, locations_linked = ?, media_url = ?, media_type = ?, ai_extracted_notes = ?,
          verification_status = ?, correction_history = ?
      WHERE id = ? AND patient_id = ?
    `).run(
      title, description, category, eventDate, sourceType, sourceReference, 
      peopleLinked, objectsLinked, locationsLinked, mediaUrl, mediaType, aiExtractedNotes,
      verificationStatus, historyJson, id, patientId
    );

    return this.findById(id, patientId);
  },

  delete(id, patientId) {
    const db = getDatabase();
    const existing = this.findById(id, patientId);
    if (!existing) return false;

    // 1. Delete associated media file on disk if stored locally
    const fileUrl = (existing.media_url && existing.media_url.startsWith('/uploads/')) 
      ? existing.media_url 
      : (existing.source_reference && existing.source_reference.startsWith('/uploads/') ? existing.source_reference : null);
    if (fileUrl) {
      try {
        const FileStorageService = require('../services/FileStorageService');
        FileStorageService.deleteFile(fileUrl);
      } catch (e) {
        // Safe to ignore file deletion error
      }
    }

    // 2. Cascade delete associated semantic vector embeddings
    try {
      db.prepare("DELETE FROM memory_embeddings WHERE patient_id = ? AND entity_type = 'memory' AND entity_id = ?")
        .run(patientId, id);
    } catch (e) {}

    // 3. Cascade delete associated knowledge graph event nodes and directed edges
    try {
      const nodes = db.prepare("SELECT id FROM graph_nodes WHERE patient_id = ? AND node_type = 'Event'").all(patientId);
      for (const n of nodes) {
        const fullNode = db.prepare('SELECT attributes FROM graph_nodes WHERE id = ?').get(n.id);
        if (fullNode && fullNode.attributes) {
          try {
            const attr = typeof fullNode.attributes === 'string' ? JSON.parse(fullNode.attributes) : fullNode.attributes;
            if (attr.sqlite_id === id) {
              db.prepare('DELETE FROM graph_edges WHERE source_node_id = ? OR target_node_id = ?').run(n.id, n.id);
              db.prepare('DELETE FROM graph_nodes WHERE id = ?').run(n.id);
            }
          } catch (err) {}
        }
      }
    } catch (e) {}

    // 4. Delete primary memory record
    const result = db.prepare('DELETE FROM memories WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  }
};

module.exports = Memory;
