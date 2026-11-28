const Routine = require('../models/Routine');
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

function parseTimeFromText(text) {
  if (!text) return null;
  const lower = text.toLowerCase();

  // Match 8:30pm, 8:30 pm, 8pm, 8 pm, 20:00, etc.
  const timeRegex = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  const match = lower.match(timeRegex);

  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const modifier = match[3] ? match[3].toLowerCase() : null;

  if (modifier === 'pm' && hours < 12) {
    hours += 12;
  } else if (modifier === 'am' && hours === 12) {
    hours = 0;
  } else if (!modifier) {
    // If no am/pm specified, check context: e.g. "8 for food", "9 for medicine" usually PM unless morning stated
    if (hours >= 1 && hours <= 6) {
      hours += 12; // 1pm - 6pm
    } else if ((hours === 8 || hours === 9 || hours === 10) && (lower.includes('night') || lower.includes('evening') || lower.includes('dinner'))) {
      hours += 12;
    }
  }

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  return `${hh}:${mm}`;
}

const HelperScheduleService = {
  /**
   * Parse natural language intent for scheduling a fixed-time task
   */
  parseScheduleIntent(queryText) {
    if (!queryText) return null;
    const lower = queryText.toLowerCase().trim();

    // Check if query is asking to list schedule
    const isListQuery = (lower.includes('schedule') || lower.includes('fixed time') || lower.includes('helper time')) &&
      (lower.includes('what') || lower.includes('show') || lower.includes('list') || lower.includes('tell me'));

    if (isListQuery) {
      return { action: 'list' };
    }

    // Check if query is setting or adding a fixed time
    const hasSetKeyword = lower.includes('set') || lower.includes('add') || lower.includes('schedule') ||
      lower.includes('fix') || lower.includes('remind') || lower.includes('time for') || lower.includes('is the time');

    const scheduledTime = parseTimeFromText(lower);
    if (!scheduledTime) return null;

    if (!hasSetKeyword && !lower.includes('time to') && !lower.includes('time for')) {
      return null;
    }

    // Determine category and announcement
    let category = 'task';
    let title = 'Scheduled Activity';
    let voiceAnnouncement = 'Time for your scheduled activity';

    if (lower.includes('med') || lower.includes('pill') || lower.includes('tablet') || lower.includes('dose')) {
      category = 'medication';
      title = scheduledTime >= '18:00' ? 'Night Medication' : 'Daily Medication';
      voiceAnnouncement = 'Time for medicine';
    } else if (lower.includes('food') || lower.includes('dinner') || lower.includes('lunch') || lower.includes('breakfast') || lower.includes('eat') || lower.includes('meal')) {
      category = 'meal';
      if (scheduledTime >= '17:00') {
        title = 'Evening Dinner / Food';
        voiceAnnouncement = 'Time for the food';
      } else if (scheduledTime >= '11:00' && scheduledTime < '16:00') {
        title = 'Lunch / Afternoon Food';
        voiceAnnouncement = 'Time for lunch';
      } else {
        title = 'Morning Breakfast';
        voiceAnnouncement = 'Time for breakfast';
      }
    } else if (lower.includes('water') || lower.includes('hydrat') || lower.includes('drink')) {
      category = 'activity';
      title = 'Hydration & Water';
      voiceAnnouncement = 'Time to drink some water';
    } else if (lower.includes('walk') || lower.includes('exercise') || lower.includes('stroll')) {
      category = 'activity';
      title = 'Daily Stroll & Exercise';
      voiceAnnouncement = 'Time for your walk';
    } else if (lower.includes('sleep') || lower.includes('bed') || lower.includes('rest')) {
      category = 'evening';
      title = 'Evening Rest & Bedtime';
      voiceAnnouncement = 'Time for rest';
    } else {
      // General title extraction
      title = 'Scheduled Work';
      voiceAnnouncement = 'Time for your scheduled work';
    }

    return {
      action: 'create',
      title,
      scheduledTime,
      category,
      voiceAnnouncement
    };
  },

  /**
   * Automatically process natural language query to add or query fixed time
   */
  async handleConversationalSchedule(patientId, queryText) {
    const intent = this.parseScheduleIntent(queryText);
    if (!intent) return null;

    if (intent.action === 'list') {
      const routines = Routine.findAllByPatientId(patientId, { isPaused: 0 });
      if (routines.length === 0) {
        return {
          answer: 'You currently have no fixed-time helper voice alerts set. A helper can add fixed times like 8:00 PM for food or 9:00 PM for medicine.',
          routines: []
        };
      }

      const listText = routines.map(r => {
        const timeFormatted = this.formatTime12h(r.scheduled_time);
        return `• ${timeFormatted} — ${r.title} (Voice: "${r.voice_announcement || 'Time for work'}")`;
      }).join('\n');

      return {
        answer: `Here are your fixed-time helper voice alerts:\n${listText}\n\nWhen the scheduled time arrives, Masthishq speaks each announcement out loud.`,
        routines
      };
    }

    if (intent.action === 'create') {
      // Create or update routine in SQLite
      const created = Routine.create({
        patientId,
        title: intent.title,
        description: `Helper fixed time alert. Speaks: "${intent.voiceAnnouncement}"`,
        routineType: intent.category,
        scheduledTime: intent.scheduledTime,
        voiceAnnouncement: intent.voiceAnnouncement,
        isCaregiverApproved: 1,
        isPaused: 0,
        isVoiceEnabled: 1
      });

      const formatted12h = this.formatTime12h(intent.scheduledTime);
      const answer = `I have set the fixed time for ${intent.title.toLowerCase()} at ${formatted12h}. When the clock hits ${formatted12h}, I will automatically speak out loud: "${intent.voiceAnnouncement}".`;

      return {
        answer,
        routine: created,
        intent
      };
    }

    return null;
  },

  /**
   * Seed standard fixed times for Eleanor Vance if not already present
   */
  seedFixedTimesIfEmpty(patientId = 1) {
    const existing = Routine.findAllByPatientId(patientId);

    const hasNightMed = existing.some(r => r.scheduled_time === '21:00' && r.routine_type === 'medication');
    const hasDinner = existing.some(r => r.scheduled_time === '20:00' && r.routine_type === 'meal');
    const hasBreakfast = existing.some(r => r.scheduled_time === '08:30');
    const hasMorningMed = existing.some(r => r.scheduled_time === '09:00' && r.routine_type === 'medication');

    if (!hasDinner) {
      Routine.create({
        patientId,
        title: 'Dinner / Evening Meal',
        description: 'Fixed helper time for food and evening dinner.',
        routineType: 'meal',
        scheduledTime: '20:00',
        voiceAnnouncement: 'Time for the food',
        isCaregiverApproved: 1,
        isPaused: 0,
        isVoiceEnabled: 1
      });
    }

    if (!hasNightMed) {
      Routine.create({
        patientId,
        title: 'Night Medicine (Blood Pressure & Memory)',
        description: 'Fixed helper time to take evening medicine.',
        routineType: 'medication',
        scheduledTime: '21:00',
        voiceAnnouncement: 'Time for medicine',
        isCaregiverApproved: 1,
        isPaused: 0,
        isVoiceEnabled: 1
      });
    }

    if (!hasBreakfast) {
      Routine.create({
        patientId,
        title: 'Morning Breakfast & Tea',
        description: 'Fixed helper time for breakfast.',
        routineType: 'meal',
        scheduledTime: '08:30',
        voiceAnnouncement: 'Time for breakfast',
        isCaregiverApproved: 1,
        isPaused: 0,
        isVoiceEnabled: 1
      });
    }

    if (!hasMorningMed) {
      Routine.create({
        patientId,
        title: 'Morning Medication',
        description: 'Fixed helper time for morning vitamins and prescriptions.',
        routineType: 'medication',
        scheduledTime: '09:00',
        voiceAnnouncement: 'Time to take your morning medication',
        isCaregiverApproved: 1,
        isPaused: 0,
        isVoiceEnabled: 1
      });
    }
  },

  formatTime12h(time24) {
    if (!time24) return '08:00 PM';
    const parts = time24.split(':');
    let hour = parseInt(parts[0], 10);
    const minute = parts[1] || '00';
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12 || 12;
    return `${hour}:${minute} ${ampm}`;
  }
};

module.exports = HelperScheduleService;
