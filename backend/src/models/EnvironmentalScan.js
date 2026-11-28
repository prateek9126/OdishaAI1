const { getDatabase } = require('../config/database');

const EnvironmentalScan = {
  findAllByPatientId(patientId, limit = 20) {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT * FROM environmental_scans
      WHERE patient_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `).all(patientId, limit);

    return rows.map(r => ({
      ...r,
      detected_objects: r.detected_objects ? (typeof r.detected_objects === 'string' ? JSON.parse(r.detected_objects) : r.detected_objects) : [],
      detected_belongings: r.detected_belongings ? (typeof r.detected_belongings === 'string' ? JSON.parse(r.detected_belongings) : r.detected_belongings) : []
    }));
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    let query = 'SELECT * FROM environmental_scans WHERE id = ?';
    const params = [id];
    if (patientId) {
      query += ' AND patient_id = ?';
      params.push(patientId);
    }
    const row = db.prepare(query).get(...params);
    if (!row) return null;
    return {
      ...row,
      detected_objects: row.detected_objects ? (typeof row.detected_objects === 'string' ? JSON.parse(row.detected_objects) : row.detected_objects) : [],
      detected_belongings: row.detected_belongings ? (typeof row.detected_belongings === 'string' ? JSON.parse(row.detected_belongings) : row.detected_belongings) : []
    };
  },

  create({
    patientId,
    sceneDescription,
    detectedObjects = [],
    detectedBelongings = [],
    roomHint = null,
    scanImageUrl = null
  }) {
    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO environmental_scans (
        patient_id, scene_description, detected_objects,
        detected_belongings, room_hint, scan_image_url
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      sceneDescription,
      typeof detectedObjects === 'string' ? detectedObjects : JSON.stringify(detectedObjects),
      typeof detectedBelongings === 'string' ? detectedBelongings : JSON.stringify(detectedBelongings),
      roomHint,
      scanImageUrl
    );

    return this.findById(result.lastInsertRowid);
  },

  getLatest(patientId) {
    const db = getDatabase();
    const row = db.prepare(`
      SELECT * FROM environmental_scans
      WHERE patient_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(patientId);
    if (!row) return null;
    return {
      ...row,
      detected_objects: row.detected_objects ? (typeof row.detected_objects === 'string' ? JSON.parse(row.detected_objects) : row.detected_objects) : [],
      detected_belongings: row.detected_belongings ? (typeof row.detected_belongings === 'string' ? JSON.parse(row.detected_belongings) : row.detected_belongings) : []
    };
  }
};

module.exports = EnvironmentalScan;
