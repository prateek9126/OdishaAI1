const { getDatabase } = require('../config/database');

const ObjectLocationLog = {
  /**
   * Record a new object location entry in complete audit history
   * If isLatest is true, sets previously active records for this object to is_latest = 0
   */
  create(data) {
    const db = getDatabase();
    const patientId = data.patientId || data.patient_id;
    const objectId = data.objectId || data.object_id || null;
    const objectName = (data.objectName || data.object_name || '').trim();
    const location = (data.location || '').trim();
    const room = (data.room || null);
    const additionalDetails = (data.additionalDetails || data.additional_details || null);
    const speakerId = data.speakerId || data.speaker_id || null;
    const speakerName = data.speakerName || data.speaker_name || null;
    const updateSource = data.updateSource || data.update_source || 'voice';
    const action = data.action || 'PLACED';
    const verificationStatus = data.verificationStatus || data.verification_status || 'verified';
    const previousLocation = data.previousLocation || data.previous_location || null;
    const rawTranscript = data.rawTranscript || data.raw_transcript || null;
    const confidence = typeof data.confidence === 'number' ? data.confidence : 0.95;
    const isLatest = data.isLatest !== undefined ? (data.isLatest ? 1 : 0) : 1;

    // If this is marked latest, clear is_latest flag on previous records for this patient + object
    if (isLatest === 1) {
      db.prepare(`
        UPDATE object_location_logs
        SET is_latest = 0
        WHERE patient_id = ? AND (
          LOWER(object_name) = LOWER(?) OR
          LOWER(object_name) LIKE ('%' || LOWER(?) || '%') OR
          LOWER(?) LIKE ('%' || LOWER(object_name) || '%')
        )
      `).run(patientId, objectName, objectName, objectName);
    }

    const stmt = db.prepare(`
      INSERT INTO object_location_logs (
        patient_id, object_id, object_name, location, room, additional_details,
        speaker_id, speaker_name, update_source, action, verification_status,
        previous_location, raw_transcript, confidence, is_latest, timestamp, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `);

    const result = stmt.run(
      patientId,
      objectId,
      objectName,
      location,
      room,
      additionalDetails,
      speakerId,
      speakerName,
      updateSource,
      action,
      verificationStatus,
      previousLocation,
      rawTranscript,
      confidence,
      isLatest
    );

    return this.findById(result.lastInsertRowid);
  },

  findById(id) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM object_location_logs WHERE id = ?').get(id);
  },

  /**
   * Find the single latest valid location for an object
   */
  findLatestByObjectName(patientId, objectName) {
    const db = getDatabase();
    const cleanName = (objectName || '').trim();
    
    // Find latest valid record (exact or related object substring) with is_latest = 1
    let record = db.prepare(`
      SELECT * FROM object_location_logs
      WHERE patient_id = ? AND (
        LOWER(object_name) = LOWER(?) OR
        LOWER(object_name) LIKE ('%' || LOWER(?) || '%') OR
        LOWER(?) LIKE ('%' || LOWER(object_name) || '%')
      ) AND is_latest = 1
      ORDER BY timestamp DESC, id DESC
      LIMIT 1
    `).get(patientId, cleanName, cleanName, cleanName);

    if (record) return record;

    // Fallback to any latest timestamped log for this object
    return db.prepare(`
      SELECT * FROM object_location_logs
      WHERE patient_id = ? AND (
        LOWER(object_name) = LOWER(?) OR
        LOWER(object_name) LIKE ('%' || LOWER(?) || '%') OR
        LOWER(?) LIKE ('%' || LOWER(object_name) || '%')
      )
      ORDER BY timestamp DESC, id DESC
      LIMIT 1
    `).get(patientId, cleanName, cleanName, cleanName);
  },

  /**
   * Retrieve complete chronological location history for a specific object
   * Never overwrites historical records
   */
  findHistoryByObjectName(patientId, objectName, limit = 20) {
    const db = getDatabase();
    const cleanName = (objectName || '').trim();
    return db.prepare(`
      SELECT * FROM object_location_logs
      WHERE patient_id = ? AND (
        LOWER(object_name) = LOWER(?) OR
        LOWER(object_name) LIKE LOWER(?)
      )
      ORDER BY timestamp DESC, id DESC
      LIMIT ?
    `).all(patientId, cleanName, `%${cleanName}%`, limit);
  },

  /**
   * Retrieve all latest valid object locations for the patient
   */
  findAllLatest(patientId) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM object_location_logs
      WHERE patient_id = ? AND is_latest = 1
      ORDER BY timestamp DESC
    `).all(patientId);
  },

  /**
   * Retrieve recent voice and manual location interactions
   */
  findRecentInteractions(patientId, limit = 25) {
    const db = getDatabase();
    return db.prepare(`
      SELECT * FROM object_location_logs
      WHERE patient_id = ?
      ORDER BY timestamp DESC, id DESC
      LIMIT ?
    `).all(patientId, limit);
  },

  /**
   * Mark an object's location as potentially outdated/missing without assigning a new location
   */
  markOutdated(patientId, objectName, details = 'Marked missing or outdated by patient') {
    const db = getDatabase();
    const cleanName = (objectName || '').trim();
    
    // Find current latest
    const latest = this.findLatestByObjectName(patientId, cleanName);
    if (!latest) return null;

    // Record a log indicating the location is outdated/missing
    return this.create({
      patientId,
      objectId: latest.object_id,
      objectName: latest.object_name,
      location: latest.location,
      room: latest.room,
      additionalDetails: details,
      speakerId: null,
      speakerName: null,
      updateSource: 'voice',
      action: 'MISSING',
      verificationStatus: 'outdated',
      previousLocation: latest.location,
      rawTranscript: details,
      confidence: 0.9,
      isLatest: 1 // becomes latest status: missing/outdated
    });
  },

  /**
   * Correct an existing object location
   */
  correctLocation(patientId, objectName, newLocation, room = null, reason = 'Voice location correction') {
    const latest = this.findLatestByObjectName(patientId, objectName);
    const prevLoc = latest ? latest.location : null;

    return this.create({
      patientId,
      objectId: latest ? latest.object_id : null,
      objectName,
      location: newLocation,
      room,
      additionalDetails: reason,
      updateSource: 'voice',
      action: 'CORRECTED',
      verificationStatus: 'verified',
      previousLocation: prevLoc,
      rawTranscript: reason,
      confidence: 0.98,
      isLatest: 1
    });
  }
};

module.exports = ObjectLocationLog;
