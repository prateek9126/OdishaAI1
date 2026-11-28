const PredictiveSuggestion = require('../models/PredictiveSuggestion');
const Routine = require('../models/Routine');
const SmartReminder = require('../models/SmartReminder');
const Memory = require('../models/Memory');
const Person = require('../models/Person');
const AssistanceEvent = require('../models/AssistanceEvent');
const PatientProfile = require('../models/PatientProfile');
const { getDatabase } = require('../config/database');
const logger = require('../utils/logger');

const PredictiveAssistanceService = {
  /**
   * Generates and returns active predictive assistance suggestions for a patient
   */
  async getPredictiveAssistance(patientId, options = {}) {
    // 1. Check patient & caregiver preferences
    const prefs = this.getPredictivePreferences(patientId);
    if (!prefs.enabled) {
      return {
        enabled: false,
        suggestions: [],
        disclaimer: 'Predictive suggestions are currently paused by patient or caregiver preference.'
      };
    }

    // 2. Synthesize new suggestions based on real database records
    await this.generateContextualSuggestions(patientId, prefs);

    // 3. Return active suggestions
    const suggestions = PredictiveSuggestion.findAllByPatientId(patientId, { activeOnly: true, limit: options.limit || 5 });

    return {
      enabled: true,
      suggestions,
      disclaimer: 'Predictive assistance generates timely cognitive suggestions derived strictly from scheduled events and past queries. Masthishq does not diagnose cognitive decline or health conditions.'
    };
  },

  /**
   * Analyzes stored data to generate grounded proactive suggestions
   */
  async generateContextualSuggestions(patientId, prefs) {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const db = getDatabase();

    try {
      // A. Family Visits / Upcoming Events
      if (prefs.suggest_family_visits) {
        const smartReminders = SmartReminder.findAllByPatientId(patientId, { status: 'pending' });
        for (const sr of smartReminders) {
          const isVisit = sr.reminder_type === 'event_based' ||
            sr.title.toLowerCase().includes('visit') ||
            sr.description.toLowerCase().includes('visit');

          if (isVisit) {
            // Find linked person or memory
            const people = Person.findAllByPatientId(patientId);
            const matchedPerson = people.find(p => sr.title.toLowerCase().includes(p.name.toLowerCase()) || sr.description.toLowerCase().includes(p.name.toLowerCase()));
            const personName = matchedPerson ? matchedPerson.name : 'your family member';

            // Find relevant memories with this person
            const memories = Memory.findAllByPatientId(patientId);
            const relatedMemory = memories.find(m => {
              const peopleLinked = Array.isArray(m.people_linked) ? m.people_linked : [];
              return matchedPerson ? peopleLinked.includes(matchedPerson.name) : m.category === 'Family';
            });

            const title = `Upcoming Visit: ${sr.title}`;
            if (!PredictiveSuggestion.existsSimilar(patientId, 'family_visit', title, 14)) {
              PredictiveSuggestion.create({
                patientId,
                suggestionType: 'family_visit',
                title,
                message: `Your family visit is scheduled for today (${sr.scheduled_time || 'afternoon'}). Would you like to review some memories associated with ${personName}?`,
                contextData: {
                  reminder_id: sr.id,
                  person_id: matchedPerson ? matchedPerson.id : null,
                  person_name: personName,
                  scheduled_time: sr.scheduled_time
                },
                suggestedMemoryId: relatedMemory ? relatedMemory.id : null
              });
            }
          }
        }
      }

      // B. Recurring Object Location Inquiries
      if (prefs.suggest_frequent_objects) {
        // Query assistance_events for recurring object searches in the last 7 days
        const objEvents = db.prepare(`
          SELECT context, COUNT(*) as count
          FROM assistance_events
          WHERE patient_id = ? AND difficulty_category = 'object_location'
            AND created_at >= datetime('now', '-7 days')
          GROUP BY context
          HAVING count >= 2
          ORDER BY count DESC
          LIMIT 2
        `).all(patientId);

        for (const ev of objEvents) {
          const title = `Frequently Checked Belonging: ${ev.context}`;
          if (!PredictiveSuggestion.existsSimilar(patientId, 'frequent_object', title, 20)) {
            PredictiveSuggestion.create({
              patientId,
              suggestionType: 'frequent_object',
              title,
              message: `You frequently check for "${ev.context}". Would you like to review its last recorded location and detection history?`,
              contextData: {
                object_query: ev.context,
                query_count: ev.count
              }
            });
          }
        }
      }

      // C. Approaching Daily Routines
      if (prefs.suggest_routines) {
        const routines = Routine.findAllByPatientId(patientId, { includeCompletionsForDate: todayStr, isPaused: 0 });
        const nextPending = routines.find(r => !r.is_completed);

        if (nextPending) {
          const title = `Approaching Routine: ${nextPending.title}`;
          if (!PredictiveSuggestion.existsSimilar(patientId, 'routine_prompt', title, 6)) {
            PredictiveSuggestion.create({
              patientId,
              suggestionType: 'routine_prompt',
              title,
              message: `Your routine "${nextPending.title}" is scheduled for ${nextPending.scheduled_time}. Take your time whenever you are ready.`,
              contextData: {
                routine_id: nextPending.id,
                scheduled_time: nextPending.scheduled_time,
                category: nextPending.category || nextPending.routine_type
              }
            });
          }
        }
      }
    } catch (err) {
      logger.warn(`[PredictiveAssistanceService] Error generating suggestions: ${err.message}`);
    }
  },

  /**
   * Retrieves predictive preferences
   */
  getPredictivePreferences(patientId) {
    const profile = PatientProfile.findByUserId(patientId);
    const prefs = profile && profile.assistance_preferences ? profile.assistance_preferences : {};
    const predictivePrefs = prefs.predictive || {};

    return {
      enabled: predictivePrefs.enabled !== false,
      suggest_family_visits: predictivePrefs.suggest_family_visits !== false,
      suggest_appointments: predictivePrefs.suggest_appointments !== false,
      suggest_frequent_objects: predictivePrefs.suggest_frequent_objects !== false,
      suggest_routines: predictivePrefs.suggest_routines !== false,
      lead_time_minutes: predictivePrefs.lead_time_minutes || 60
    };
  },

  /**
   * Updates predictive preferences
   */
  updatePredictivePreferences(patientId, newPrefs) {
    const profile = PatientProfile.findByUserId(patientId);
    const currentPrefs = profile && profile.assistance_preferences ? profile.assistance_preferences : {};
    const mergedPredictive = {
      ...(currentPrefs.predictive || {}),
      ...newPrefs
    };

    const updated = PatientProfile.updateByUserId(patientId, {
      assistance_preferences: {
        ...currentPrefs,
        predictive: mergedPredictive
      }
    });

    return this.getPredictivePreferences(patientId);
  }
};

module.exports = PredictiveAssistanceService;
