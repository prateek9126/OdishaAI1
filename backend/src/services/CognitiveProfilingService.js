const AssistanceEvent = require('../models/AssistanceEvent');
const CaregiverFeedback = require('../models/CaregiverFeedback');

const CATEGORY_METADATA = {
  person_recall: {
    label: 'Familiar Person Recognition',
    description: 'Queries seeking identification, relationship context, or background for relatives and caregivers.'
  },
  object_location: {
    label: 'Everyday Belonging Location',
    description: 'Queries regarding last known locations of glasses, keys, medications, and personal items.'
  },
  event_recall: {
    label: 'Autobiographical Event Recall',
    description: 'Queries regarding recent family visits, clinical checkups, or life milestones.'
  },
  task_routine: {
    label: 'Daily Care Routine Adherence',
    description: 'Inquiries regarding medication schedule, hydration, and scheduled appointments.'
  },
  general_orientation: {
    label: 'Day and Spatial Orientation',
    description: 'Questions regarding the current date, day of week, or domestic spatial layout.'
  }
};

const CognitiveProfilingService = {
  /**
   * Records a factual assistance encounter
   */
  recordEvent({ patientId, difficultyCategory, context, assistanceLevel = 3, outcome = 'resolved' }) {
    if (!CATEGORY_METADATA[difficultyCategory]) {
      throw new Error(`Invalid difficulty category: ${difficultyCategory}`);
    }

    return AssistanceEvent.create({
      patientId,
      difficultyCategory,
      context,
      assistanceLevel,
      outcome
    });
  },

  /**
   * Generates factual frequency-based assistance pattern profile
   * STRICT: No clinical diagnoses, no dementia scores, no speculative metrics.
   */
  getProfileSummary(patientId, days = 7) {
    const rawFrequencies = AssistanceEvent.getCategoryFrequency(patientId, days);
    const recentEvents = AssistanceEvent.findAllByPatientId(patientId, 10);
    const feedbackList = CaregiverFeedback.findAllByPatientId(patientId);

    const totalInquiries = rawFrequencies.reduce((sum, item) => sum + item.count, 0);

    const patterns = rawFrequencies.map(item => {
      const meta = CATEGORY_METADATA[item.difficulty_category] || {
        label: item.difficulty_category,
        description: 'Assistance encounter'
      };

      const percentage = totalInquiries > 0 ? Math.round((item.count / totalInquiries) * 100) : 0;

      return {
        category: item.difficulty_category,
        label: meta.label,
        description: meta.description,
        count: item.count,
        percentage,
        observational_summary: `${meta.label}: Requested ${item.count} time${item.count === 1 ? '' : 's'} in the past ${days} days.`
      };
    });

    return {
      timeframe_days: days,
      total_recorded_events: totalInquiries,
      clinical_disclaimer: 'These records reflect factual assistance query frequencies and user interactions. They are not clinical diagnostic scores and do not diagnose cognitive conditions.',
      patterns,
      recent_assistance_events: recentEvents,
      caregiver_feedback: feedbackList
    };
  },

  /**
   * Records caregiver observational review or correction
   */
  recordCaregiverFeedback({ patientId, assistanceEventId, feedback, correction = null }) {
    return CaregiverFeedback.create({
      patientId,
      assistanceEventId,
      feedback,
      correction
    });
  }
};

module.exports = CognitiveProfilingService;
