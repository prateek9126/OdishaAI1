const Memory = require('../models/Memory');
const TrackedObject = require('../models/TrackedObject');
const AssistanceEvent = require('../models/AssistanceEvent');
const Routine = require('../models/Routine');
const SmartReminder = require('../models/SmartReminder');
const UncertaintyRecord = require('../models/UncertaintyRecord');
const PatientProfile = require('../models/PatientProfile');
const RecurringObjectService = require('./RecurringObjectService');
const { getDatabase } = require('../config/database');
const logger = require('../utils/logger');

const CaregiverInsightsService = {
  /**
   * Compiles factual operational insights for caregiver oversight
   */
  async getCaregiverInsights(patientId) {
    const db = getDatabase();

    // 1. Frequently Requested Assistance Categories
    const categoryRows = db.prepare(`
      SELECT difficulty_category, COUNT(*) as count
      FROM assistance_events
      WHERE patient_id = ?
        AND created_at >= datetime('now', '-14 days')
      GROUP BY difficulty_category
      ORDER BY count DESC
    `).all(patientId);

    const totalEvents = categoryRows.reduce((acc, r) => acc + r.count, 0);
    const frequentCategories = categoryRows.map(r => ({
      category: r.difficulty_category,
      count: r.count,
      percentage: totalEvents > 0 ? Math.round((r.count / totalEvents) * 100) : 0
    }));

    // 2. Upcoming Scheduled Activities & Routines
    const routines = Routine.findAllByPatientId(patientId, { isPaused: 0 });
    const smartReminders = SmartReminder.findAllByPatientId(patientId, { status: 'pending' });

    // 3. Unverified Memory Records
    const allMemories = Memory.findAllByPatientId(patientId);
    const unverifiedMemories = allMemories.filter(m => m.verification_status === 'unverified' || m.verification_status === 'needs_review');

    // 4. Pending Uncertainty & Conflict Records
    const pendingUncertainties = UncertaintyRecord.findAllByPatientId(patientId, { pendingOnly: true });

    // 5. Frequently Searched Objects
    const frequentObjects = await RecurringObjectService.getAllFrequentLocations(patientId);

    // 6. Recently Added Personal Memories (Last 5)
    const recentMemories = allMemories.slice(0, 5).map(m => ({
      id: m.id,
      title: m.title,
      event_date: m.event_date,
      category: m.category,
      verification_status: m.verification_status,
      created_at: m.created_at
    }));

    // 7. Caregiver Verification Activity
    const verificationLogs = db.prepare(`
      SELECT * FROM caregiver_contributions
      WHERE patient_id = ?
      ORDER BY created_at DESC
      LIMIT 10
    `).all(patientId);

    // 8. Patient Assistance Preferences & Communication Style
    const profile = PatientProfile.findByUserId(patientId);
    const prefs = profile && profile.assistance_preferences ? profile.assistance_preferences : {};

    return {
      overview_stats: {
        total_interactions_last_14d: totalEvents,
        unverified_memories_count: unverifiedMemories.length,
        pending_uncertainties_count: pendingUncertainties.length,
        active_routines_count: routines.length,
        pending_reminders_count: smartReminders.length
      },
      frequent_assistance_categories: frequentCategories,
      upcoming_activities: {
        routines: routines.map(r => ({ id: r.id, title: r.title, time: r.scheduled_time, type: r.routine_type })),
        reminders: smartReminders.map(sr => ({ id: sr.id, title: sr.title, time: sr.scheduled_time, type: sr.reminder_type }))
      },
      unverified_memories: unverifiedMemories.map(m => ({
        id: m.id,
        title: m.title,
        category: m.category,
        date: m.event_date,
        status: m.verification_status
      })),
      pending_uncertainties: pendingUncertainties,
      frequently_searched_objects: frequentObjects,
      recently_added_memories: recentMemories,
      recent_caregiver_actions: verificationLogs,
      patient_preferences: {
        language: profile ? profile.preferred_language : 'en',
        preferred_level: prefs.preferred_level || 3,
        voice_speed: prefs.voice_speed || 'normal',
        response_style: prefs.response_style || 'contextual',
        response_length: prefs.response_length || 'detailed'
      },
      disclaimer: 'Caregiver insights present observational, factual logs of system queries and scheduled routines. No clinical diagnostic risk scores or speculative cognitive decline predictions are produced.'
    };
  }
};

module.exports = CaregiverInsightsService;
