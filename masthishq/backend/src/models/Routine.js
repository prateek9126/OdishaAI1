const { getDatabase } = require('../config/database');

const Routine = {
  findAllByPatientId(patientId, options = {}) {
    const db = getDatabase();
    let query = `
      SELECT r.* 
      FROM routines r
      WHERE r.patient_id = ?
    `;
    const params = [patientId];

    if (options.isPaused !== undefined && options.isPaused !== null) {
      query += ' AND r.is_paused = ?';
      params.push(options.isPaused ? 1 : 0);
    }

    query += ' ORDER BY r.scheduled_time ASC';
    const routines = db.prepare(query).all(...params);

    const forDate = options.includeCompletionsForDate || null;
    if (forDate) {
      const completions = db.prepare(`
        SELECT routine_id, completed_at, notes
        FROM routine_completions
        WHERE completed_date = ?
      `).all(forDate);

      const completionMap = new Map();
      completions.forEach(c => completionMap.set(c.routine_id, c));

      return routines.map(r => {
        const c = completionMap.get(r.id);
        const isCompleted = !!c;
        const voiceText = r.voice_announcement || Routine.generateDefaultVoiceAnnouncement(r.title, r.routine_type);
        return {
          ...r,
          category: r.routine_type,
          routine_time: r.scheduled_time,
          voice_announcement: voiceText,
          spoken_language: r.spoken_language || 'en',
          is_voice_enabled: r.is_voice_enabled !== 0 ? 1 : 0,
          is_active: r.is_paused === 0 ? 1 : 0,
          is_completed: isCompleted,
          completed: isCompleted,
          completed_at: c ? c.completed_at : null,
          completion_notes: c ? c.notes : null
        };
      });
    }

    return routines.map(r => {
      const voiceText = r.voice_announcement || Routine.generateDefaultVoiceAnnouncement(r.title, r.routine_type);
      return {
        ...r,
        category: r.routine_type,
        routine_time: r.scheduled_time,
        voice_announcement: voiceText,
        spoken_language: r.spoken_language || 'en',
        is_voice_enabled: r.is_voice_enabled !== 0 ? 1 : 0,
        is_active: r.is_paused === 0 ? 1 : 0,
        is_completed: false,
        completed: false
      };
    });
  },

  findById(id, patientId = null) {
    const db = getDatabase();
    let row;
    if (patientId) {
      row = db.prepare('SELECT * FROM routines WHERE id = ? AND patient_id = ?').get(id, patientId);
    } else {
      row = db.prepare('SELECT * FROM routines WHERE id = ?').get(id);
    }
    if (!row) return null;
    const voiceText = row.voice_announcement || Routine.generateDefaultVoiceAnnouncement(row.title, row.routine_type);
    return {
      ...row,
      category: row.routine_type,
      routine_time: row.scheduled_time,
      voice_announcement: voiceText,
      spoken_language: row.spoken_language || 'en',
      is_voice_enabled: row.is_voice_enabled !== 0 ? 1 : 0,
      is_active: row.is_paused === 0 ? 1 : 0,
      is_completed: false,
      completed: false
    };
  },

  generateDefaultVoiceAnnouncement(title, routineType) {
    const lower = ((title || '') + ' ' + (routineType || '')).toLowerCase();
    if (lower.includes('med') || lower.includes('pill') || lower.includes('dose') || lower.includes('tablet')) {
      return 'Time for medicine';
    }
    if (lower.includes('food') || lower.includes('eat') || lower.includes('meal') || lower.includes('dinner') || lower.includes('lunch') || lower.includes('breakfast')) {
      return 'Time for the food';
    }
    if (lower.includes('water') || lower.includes('drink') || lower.includes('hydrat')) {
      return 'Time to drink some water';
    }
    return `Time for ${title || 'your scheduled work'}`;
  },

  create({
    patientId,
    title,
    description = '',
    routineType = 'task',
    scheduledTime,
    daysOfWeek = '["mon","tue","wed","thu","fri","sat","sun"]',
    isCaregiverApproved = 1,
    isPaused = 0,
    voiceAnnouncement = null,
    voice_announcement = null,
    spokenLanguage = 'en',
    spoken_language = 'en',
    isVoiceEnabled = 1,
    is_voice_enabled = 1
  }) {
    const db = getDatabase();
    const daysStr = typeof daysOfWeek === 'string' ? daysOfWeek : JSON.stringify(daysOfWeek);
    const finalVoiceAnnouncement = voiceAnnouncement || voice_announcement || this.generateDefaultVoiceAnnouncement(title, routineType);
    const finalLang = spokenLanguage || spoken_language || 'en';
    const finalVoiceEnabled = (isVoiceEnabled !== undefined && isVoiceEnabled !== null) ? (isVoiceEnabled ? 1 : 0) : ((is_voice_enabled !== undefined && is_voice_enabled !== null) ? (is_voice_enabled ? 1 : 0) : 1);

    const result = db.prepare(`
      INSERT INTO routines (
        patient_id, title, description, routine_type, 
        scheduled_time, days_of_week, is_caregiver_approved, is_paused,
        voice_announcement, spoken_language, is_voice_enabled
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      title,
      description,
      routineType,
      scheduledTime,
      daysStr,
      isCaregiverApproved ? 1 : 0,
      isPaused ? 1 : 0,
      finalVoiceAnnouncement,
      finalLang,
      finalVoiceEnabled
    );

    return this.findById(result.lastInsertRowid);
  },

  update(id, patientId, fields) {
    const db = getDatabase();
    const current = this.findById(id, patientId);
    if (!current) return null;

    const title = fields.title !== undefined ? fields.title : current.title;
    const description = fields.description !== undefined ? fields.description : current.description;
    const routineType = fields.routine_type !== undefined ? fields.routine_type : (fields.category !== undefined ? fields.category : current.routine_type);
    const scheduledTime = fields.scheduled_time !== undefined ? fields.scheduled_time : (fields.routine_time !== undefined ? fields.routine_time : current.scheduled_time);
    const daysOfWeek = fields.days_of_week !== undefined
      ? (typeof fields.days_of_week === 'string' ? fields.days_of_week : JSON.stringify(fields.days_of_week))
      : current.days_of_week;
    const isCaregiverApproved = fields.is_caregiver_approved !== undefined ? (fields.is_caregiver_approved ? 1 : 0) : current.is_caregiver_approved;
    const isPaused = fields.is_paused !== undefined ? (fields.is_paused ? 1 : 0) : (fields.is_active !== undefined ? (fields.is_active ? 0 : 1) : current.is_paused);
    const voiceAnnouncement = fields.voice_announcement !== undefined ? fields.voice_announcement : (fields.voiceAnnouncement !== undefined ? fields.voiceAnnouncement : current.voice_announcement);
    const spokenLanguage = fields.spoken_language !== undefined ? fields.spoken_language : (fields.spokenLanguage !== undefined ? fields.spokenLanguage : current.spoken_language);
    const isVoiceEnabled = fields.is_voice_enabled !== undefined ? (fields.is_voice_enabled ? 1 : 0) : (fields.isVoiceEnabled !== undefined ? (fields.isVoiceEnabled ? 1 : 0) : current.is_voice_enabled);

    db.prepare(`
      UPDATE routines
      SET title = ?, description = ?, routine_type = ?, scheduled_time = ?,
          days_of_week = ?, is_caregiver_approved = ?, is_paused = ?,
          voice_announcement = ?, spoken_language = ?, is_voice_enabled = ?
      WHERE id = ? AND patient_id = ?
    `).run(
      title,
      description,
      routineType,
      scheduledTime,
      daysOfWeek,
      isCaregiverApproved,
      isPaused,
      voiceAnnouncement,
      spokenLanguage,
      isVoiceEnabled,
      id,
      patientId
    );

    return this.findById(id, patientId);
  },

  delete(id, patientId) {
    const db = getDatabase();
    const result = db.prepare('DELETE FROM routines WHERE id = ? AND patient_id = ?').run(id, patientId);
    return result.changes > 0;
  },

  markCompleted({ routineId, patientId, completedDate, notes = '', completionType = 'voice_prompted', autonomyScore = null }) {
    const db = getDatabase();
    const routine = this.findById(routineId, patientId);
    if (!routine) return null;

    const finalType = (completionType === 'self_initiated' || completionType === 'autonomous')
      ? 'self_initiated'
      : (completionType === 'caregiver_assisted' ? 'caregiver_assisted' : 'voice_prompted');

    const finalScore = autonomyScore !== null
      ? autonomyScore
      : (finalType === 'self_initiated' ? 3 : (finalType === 'caregiver_assisted' ? 1 : 2));

    db.prepare(`
      INSERT OR REPLACE INTO routine_completions (routine_id, completed_date, notes, completion_type, autonomy_score)
      VALUES (?, ?, ?, ?, ?)
    `).run(routineId, completedDate, notes, finalType, finalScore);

    return {
      routine_id: routineId,
      completed_date: completedDate,
      is_completed: true,
      completion_type: finalType,
      autonomy_score: finalScore,
      notes
    };
  },

  unmarkCompleted({ routineId, patientId, completedDate }) {
    const db = getDatabase();
    const routine = this.findById(routineId, patientId);
    if (!routine) return false;

    const res = db.prepare(`
      DELETE FROM routine_completions
      WHERE routine_id = ? AND completed_date = ?
    `).run(routineId, completedDate);

    return res.changes > 0;
  },

  toggleToday({ routineId, patientId, completedDate = null, notes = '' }) {
    const db = getDatabase();
    const routine = this.findById(routineId, patientId);
    if (!routine) return null;

    const date = completedDate || new Date().toISOString().split('T')[0];
    const existing = db.prepare('SELECT id FROM routine_completions WHERE routine_id = ? AND completed_date = ?').get(routineId, date);

    if (existing) {
      db.prepare('DELETE FROM routine_completions WHERE id = ?').run(existing.id);
      return { routine_id: routineId, completed_date: date, completed: false, is_completed: false };
    } else {
      db.prepare('INSERT INTO routine_completions (routine_id, completed_date, notes) VALUES (?, ?, ?)').run(routineId, date, notes);
      return { routine_id: routineId, completed_date: date, completed: true, is_completed: true };
    }
  },

  getHistory(patientId, limit = 30) {
    const db = getDatabase();
    return db.prepare(`
      SELECT rc.id, rc.routine_id, r.title, r.routine_type, rc.completed_date, rc.completed_at, rc.notes
      FROM routine_completions rc
      JOIN routines r ON rc.routine_id = r.id
      WHERE r.patient_id = ?
      ORDER BY rc.completed_date DESC, rc.completed_at DESC
      LIMIT ?
    `).all(patientId, limit);
  }
};

module.exports = Routine;
