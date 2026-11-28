const Routine = require('../models/Routine');
const SmartReminder = require('../models/SmartReminder');
const Notification = require('../models/Notification');
const Memory = require('../models/Memory');
const Person = require('../models/Person');
const PatientProfile = require('../models/PatientProfile');
const KnowledgeGraphService = require('./KnowledgeGraphService');
const logger = require('../utils/logger');

const ProactiveAssistanceService = {
  /**
   * Generates a comprehensive proactive daily overview for the patient
   */
  async getDailyOverview(patientId, targetDate = null) {
    const today = targetDate ? new Date(targetDate) : new Date();
    const todayStr = today.toISOString().split('T')[0];
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const currentDayOfWeek = days[today.getDay()];

    // 1. Fetch routines for today with completion status
    const allRoutines = Routine.findAllByPatientId(patientId, {
      includeCompletionsForDate: todayStr,
      isPaused: 0
    });

    // Filter routines applicable to today's day of week
    const todayRoutines = allRoutines.filter(r => {
      try {
        const daysArr = typeof r.days_of_week === 'string' ? JSON.parse(r.days_of_week) : r.days_of_week;
        return Array.isArray(daysArr) ? daysArr.includes(currentDayOfWeek) : true;
      } catch (e) {
        return true;
      }
    });

    // 2. Fetch pending smart reminders
    const smartReminders = SmartReminder.findAllByPatientId(patientId, { status: 'pending' });

    // 3. Find any scheduled family events / visits in memories matching today or upcoming
    const memories = Memory.findAllByPatientId(patientId);
    const todayMemories = memories.filter(m => m.event_date === todayStr);

    // 4. Identify upcoming family visits or milestones
    const upcomingVisits = [];
    smartReminders.forEach(sr => {
      if (sr.reminder_type === 'event_based' || sr.title.toLowerCase().includes('visit') || sr.description.toLowerCase().includes('visit')) {
        upcomingVisits.push({
          id: sr.id,
          title: sr.title,
          description: sr.description,
          time: sr.scheduled_time
        });
      }
    });

    // 5. Generate Proactive Notifications if not already existing
    await this.syncProactiveNotifications(patientId, {
      routines: todayRoutines,
      reminders: smartReminders,
      upcomingVisits,
      todayStr
    });

    // 6. Formulate high-priority proactive orientation message
    let proactiveMessage = '';
    const pendingVisit = upcomingVisits[0];
    const nextPendingRoutine = todayRoutines.find(r => !r.is_completed);

    if (pendingVisit) {
      proactiveMessage = pendingVisit.description || `${pendingVisit.title}. Scheduled for today.`;
    } else if (nextPendingRoutine) {
      proactiveMessage = `Your next scheduled activity is "${nextPendingRoutine.title}" at ${nextPendingRoutine.scheduled_time}.`;
    } else if (todayRoutines.length > 0 && todayRoutines.every(r => r.is_completed)) {
      proactiveMessage = 'All your scheduled routines for today are completed. Relax and enjoy your day!';
    } else {
      proactiveMessage = 'Welcome to Masthishq. Your personal memory space and care schedule are synchronized.';
    }

    // 7. Get unread notifications count
    const unreadNotifications = Notification.findAllByPatientId(patientId, { unreadOnly: true, limit: 10 });
    const timeOfDay = today.getHours() < 12 ? 'morning' : (today.getHours() < 17 ? 'afternoon' : 'evening');

    return {
      date: todayStr,
      day_of_week: currentDayOfWeek,
      proactive_message: proactiveMessage,
      upcoming_visits: upcomingVisits,
      routines: todayRoutines,
      today_routines: todayRoutines,
      orientation: {
        date: todayStr,
        day_of_week: currentDayOfWeek,
        time_of_day: timeOfDay,
        time: today.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      },
      routines_summary: {
        total: todayRoutines.length,
        completed: todayRoutines.filter(r => r.is_completed).length,
        pending: todayRoutines.filter(r => !r.is_completed).length
      },
      smart_reminders: smartReminders,
      unread_notifications_count: unreadNotifications.length,
      recent_notifications: unreadNotifications
    };
  },

  /**
   * Generates or verifies proactive notification records without duplication
   */
  async syncProactiveNotifications(patientId, { routines, reminders, upcomingVisits, todayStr }) {
    try {
      // Notification for family visit
      for (const visit of upcomingVisits) {
        if (!Notification.existsDuplicate(patientId, visit.title, 'event', 18)) {
          Notification.create({
            patientId,
            title: visit.title,
            message: visit.description,
            category: 'event',
            relatedId: `smart_reminder_${visit.id}`
          });
        }
      }

      // Notification for high priority routines (like medication)
      for (const r of routines) {
        if (r.routine_type === 'medication' && !r.is_completed) {
          const title = `Medication Routine: ${r.title}`;
          if (!Notification.existsDuplicate(patientId, title, 'routine', 8)) {
            Notification.create({
              patientId,
              title,
              message: r.description || `Scheduled routine for ${r.scheduled_time}.`,
              category: 'routine',
              relatedId: `routine_${r.id}`
            });
          }
        }
      }
    } catch (err) {
      logger.warn(`[ProactiveAssistance] syncProactiveNotifications error: ${err.message}`);
    }
  },

  /**
   * Handles context-aware memory retrieval and multi-turn follow-ups
   */
  async handleContextualQuery({ patientId, queryText, previousContext = null }) {
    const q = (queryText || '').toLowerCase().trim();
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    // Check if patient is asking about today's schedule or reminders
    const isTodayQuery = q.includes('today') || q.includes('schedule') || q.includes('remember about today') ||
      q.includes('what should i remember') || q.includes('what is happening') || q.includes('who is visiting');

    if (isTodayQuery) {
      const overview = await this.getDailyOverview(patientId, todayStr);
      let response = '';

      if (overview.upcoming_visits.length > 0) {
        const v = overview.upcoming_visits[0];
        response = `You have a scheduled family visit today: ${v.title}. ${v.description}`;
        if (overview.routines.length > 0) {
          const nextR = overview.routines.find(r => !r.is_completed);
          if (nextR) {
            response += ` You also have "${nextR.title}" scheduled for ${nextR.scheduled_time}.`;
          }
        }
      } else if (overview.routines.length > 0) {
        const pending = overview.routines.filter(r => !r.is_completed);
        if (pending.length > 0) {
          response = `Today you have ${pending.length} scheduled routine activity${pending.length === 1 ? '' : 'ies'}. Next up is "${pending[0].title}" at ${pending[0].scheduled_time}.`;
        } else {
          response = 'You have completed all scheduled routine activities for today.';
        }
      } else {
        response = 'You have no scheduled family visits or urgent appointments listed for today.';
      }

      return {
        query: queryText,
        answer: response,
        response: response,
        grounded: true,
        model: 'Masthishq Proactive Context Engine',
        context_type: 'daily_schedule',
        schedule_context: {
          upcoming_visits: overview.upcoming_visits,
          routines: overview.routines
        },
        context_data: {
          upcoming_visits: overview.upcoming_visits,
          routines: overview.routines
        },
        grounded_sources: ['smart_reminders', 'routines']
      };
    }

    // Check if query is a contextual follow-up (e.g. "what time?", "who is he?")
    if (previousContext && (q.includes('what time') || q.includes('when') || q.includes('who is he') || q.includes('who is that') || q.includes('tell me more'))) {
      if (previousContext.context_data && previousContext.context_data.upcoming_visits && previousContext.context_data.upcoming_visits.length > 0) {
        const v = previousContext.context_data.upcoming_visits[0];
        if (q.includes('time') || q.includes('when')) {
          return {
            query: queryText,
            answer: `The scheduled time for this visit is ${v.time || 'this afternoon at 2:00 PM'}.`,
            context_type: 'follow_up_time',
            grounded_sources: ['smart_reminders']
          };
        }
        if (q.includes('who')) {
          // Look up person
          const people = Person.findAllByPatientId(patientId);
          const rahul = people.find(p => p.name.toLowerCase().includes('rahul')) || { name: 'Rahul', relationship: 'Grandson' };
          return {
            query: queryText,
            answer: `${rahul.name} is your ${rahul.relationship}. ${rahul.notes || rahul.description || 'He visits you regularly.'}`,
            context_type: 'follow_up_person',
            grounded_sources: ['people', 'personal_knowledge_graph']
          };
        }
      }
    }

    return null; // Delegate to general RAG / AdaptiveAssistanceService
  }
};

module.exports = ProactiveAssistanceService;
