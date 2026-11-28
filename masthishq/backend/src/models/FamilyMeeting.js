const { getDatabase } = require('../config/database');

function getTodayIsoDate() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCurrentTimeString() {
  const d = new Date();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

const FamilyMeeting = {
  /**
   * Create a new family meeting with participants
   */
  create(data) {
    const db = getDatabase();

    const stmt = db.prepare(`
      INSERT INTO family_meetings (
        patient_id, title, description, purpose,
        meeting_date, meeting_time, duration_minutes,
        location, created_by, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      data.patient_id,
      data.title,
      data.description || null,
      data.purpose || 'Family Visit & Memory Review',
      data.meeting_date,
      data.meeting_time,
      data.duration_minutes || 60,
      data.location,
      data.created_by || null,
      data.status || 'scheduled',
      data.notes || null
    );

    const meetingId = result.lastInsertRowid;

    // Insert participants
    if (Array.isArray(data.participant_ids) && data.participant_ids.length > 0) {
      const partStmt = db.prepare(`
        INSERT OR IGNORE INTO family_meeting_participants (meeting_id, person_id, role, status)
        VALUES (?, ?, ?, ?)
      `);

      for (const personId of data.participant_ids) {
        if (personId) {
          partStmt.run(meetingId, Number(personId), 'participant', 'confirmed');
        }
      }
    }

    return this.findById(meetingId, data.patient_id);
  },

  /**
   * Find meeting by ID and patient ID, including participant details
   */
  findById(id, patientId) {
    const db = getDatabase();

    const meeting = db.prepare(`
      SELECT m.*, u.name as creator_name
      FROM family_meetings m
      LEFT JOIN users u ON m.created_by = u.id
      WHERE m.id = ? AND m.patient_id = ?
    `).get(id, patientId);

    if (!meeting) return null;

    // Attach participants
    const participants = db.prepare(`
      SELECT 
        p.id as person_id,
        p.name,
        p.relationship,
        p.photo_url,
        p.generation,
        fmp.role,
        fmp.status as participant_status
      FROM family_meeting_participants fmp
      JOIN people p ON fmp.person_id = p.id
      WHERE fmp.meeting_id = ?
      ORDER BY p.name ASC
    `).all(id);

    meeting.participants = participants;
    meeting.is_upcoming = this._isUpcoming(meeting.meeting_date, meeting.meeting_time, meeting.status);

    return meeting;
  },

  /**
   * Find all meetings for a patient, optionally partitioned into upcoming and past
   */
  findAllByPatientId(patientId, options = {}) {
    const db = getDatabase();

    let sql = `
      SELECT m.*, u.name as creator_name
      FROM family_meetings m
      LEFT JOIN users u ON m.created_by = u.id
      WHERE m.patient_id = ?
    `;
    const params = [patientId];

    if (options.status) {
      sql += ' AND m.status = ?';
      params.push(options.status);
    }

    if (options.personId) {
      sql += ` AND m.id IN (
        SELECT meeting_id FROM family_meeting_participants WHERE person_id = ?
      )`;
      params.push(Number(options.personId));
    }

    sql += ' ORDER BY m.meeting_date ASC, m.meeting_time ASC';

    const meetings = db.prepare(sql).all(...params);

    // Fetch participants for all meetings in one pass
    const meetingIds = meetings.map(m => m.id);
    let participantsMap = {};

    if (meetingIds.length > 0) {
      const placeholders = meetingIds.map(() => '?').join(',');
      const allParts = db.prepare(`
        SELECT 
          fmp.meeting_id,
          p.id as person_id,
          p.name,
          p.relationship,
          p.photo_url,
          p.generation,
          fmp.role,
          fmp.status as participant_status
        FROM family_meeting_participants fmp
        JOIN people p ON fmp.person_id = p.id
        WHERE fmp.meeting_id IN (${placeholders})
        ORDER BY p.name ASC
      `).all(...meetingIds);

      for (const p of allParts) {
        if (!participantsMap[p.meeting_id]) {
          participantsMap[p.meeting_id] = [];
        }
        participantsMap[p.meeting_id].push(p);
      }
    }

    const today = getTodayIsoDate();
    const nowTime = getCurrentTimeString();

    const upcoming = [];
    const past = [];

    for (const m of meetings) {
      m.participants = participantsMap[m.id] || [];
      m.is_upcoming = this._isUpcoming(m.meeting_date, m.meeting_time, m.status, today, nowTime);

      if (m.is_upcoming) {
        upcoming.push(m);
      } else {
        past.push(m);
      }
    }

    // Past meetings sorted reverse chronological (most recent first)
    past.sort((a, b) => {
      if (a.meeting_date !== b.meeting_date) {
        return b.meeting_date.localeCompare(a.meeting_date);
      }
      return (b.meeting_time || '').localeCompare(a.meeting_time || '');
    });

    if (options.timeframe === 'upcoming') {
      return { meetings: upcoming, total: upcoming.length };
    } else if (options.timeframe === 'past') {
      return { meetings: past, total: past.length };
    }

    return {
      all: meetings,
      upcoming,
      past,
      total: meetings.length,
      upcoming_count: upcoming.length,
      past_count: past.length
    };
  },

  /**
   * Find all meetings involving a specific family member
   */
  findByPersonId(personId, patientId) {
    return this.findAllByPatientId(patientId, { personId });
  },

  /**
   * Update an existing meeting
   */
  update(id, patientId, data) {
    const db = getDatabase();

    const current = this.findById(id, patientId);
    if (!current) return null;

    const updatedTitle = data.title !== undefined ? data.title : current.title;
    const updatedDesc = data.description !== undefined ? data.description : current.description;
    const updatedPurpose = data.purpose !== undefined ? data.purpose : current.purpose;
    const updatedDate = data.meeting_date !== undefined ? data.meeting_date : current.meeting_date;
    const updatedTime = data.meeting_time !== undefined ? data.meeting_time : current.meeting_time;
    const updatedDur = data.duration_minutes !== undefined ? data.duration_minutes : current.duration_minutes;
    const updatedLoc = data.location !== undefined ? data.location : current.location;
    const updatedStatus = data.status !== undefined ? data.status : current.status;
    const updatedNotes = data.notes !== undefined ? data.notes : current.notes;

    db.prepare(`
      UPDATE family_meetings SET
        title = ?,
        description = ?,
        purpose = ?,
        meeting_date = ?,
        meeting_time = ?,
        duration_minutes = ?,
        location = ?,
        status = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND patient_id = ?
    `).run(
      updatedTitle,
      updatedDesc,
      updatedPurpose,
      updatedDate,
      updatedTime,
      updatedDur,
      updatedLoc,
      updatedStatus,
      updatedNotes,
      id,
      patientId
    );

    // Sync participants if participant_ids provided
    if (Array.isArray(data.participant_ids)) {
      db.prepare('DELETE FROM family_meeting_participants WHERE meeting_id = ?').run(id);

      const partStmt = db.prepare(`
        INSERT OR IGNORE INTO family_meeting_participants (meeting_id, person_id, role, status)
        VALUES (?, ?, ?, ?)
      `);

      for (const personId of data.participant_ids) {
        if (personId) {
          partStmt.run(id, Number(personId), 'participant', 'confirmed');
        }
      }
    }

    return this.findById(id, patientId);
  },

  /**
   * Delete a meeting
   */
  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM family_meetings WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  },

  /**
   * Internal helper to determine if a meeting is upcoming
   */
  _isUpcoming(meetingDate, meetingTime, status, today = null, nowTime = null) {
    if (status === 'completed' || status === 'cancelled') {
      return false;
    }
    const curDate = today || getTodayIsoDate();
    if (meetingDate > curDate) return true;
    if (meetingDate < curDate) return false;
    // Same day
    const curTime = nowTime || getCurrentTimeString();
    return (meetingTime || '00:00') >= curTime;
  }
};

module.exports = FamilyMeeting;
