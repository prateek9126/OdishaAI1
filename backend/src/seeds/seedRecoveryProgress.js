const { getDatabase } = require('../config/database');
const Routine = require('../models/Routine');
const HelperScheduleService = require('../services/HelperScheduleService');

function seedRecoveryProgress(db) {
  const patientId = 1;

  // Ensure standard fixed times exist
  HelperScheduleService.seedFixedTimesIfEmpty(patientId);

  const routines = Routine.findAllByPatientId(patientId);
  if (!routines || routines.length === 0) return;

  const dinnerRoutine = routines.find(r => r.scheduled_time === '20:00' || r.routine_type === 'meal') || routines[0];
  const medRoutine = routines.find(r => r.scheduled_time === '21:00' || r.routine_type === 'medication') || routines[1] || routines[0];
  const breakfastRoutine = routines.find(r => r.scheduled_time === '08:30') || routines[2] || routines[0];

  const today = new Date();

  // Helper to format date offset
  const getDateOffset = (offsetDays) => {
    const d = new Date(today);
    d.setDate(today.getDate() - offsetDays);
    return d.toISOString().split('T')[0];
  };

  // Seed 7 days of realistic progression
  // Day -6 to Day -3: 4 consecutive days of voice-prompted reminders for dinner (Prompted)
  // Day -2, Day -1, Today: Self-initiated meal completion (Autonomy Breakthrough!)
  const schedulePlan = [
    { offset: 6, routine: dinnerRoutine, type: 'voice_prompted', score: 1, notes: 'Prompted by 8:00 PM voice alert. Completed after audio chime.' },
    { offset: 6, routine: medRoutine, type: 'voice_prompted', score: 1, notes: 'Prompted by 9:00 PM voice alert.' },

    { offset: 5, routine: dinnerRoutine, type: 'voice_prompted', score: 1, notes: 'Prompted by 8:00 PM voice alert. Ate dinner with assistance.' },
    { offset: 5, routine: medRoutine, type: 'voice_prompted', score: 2, notes: 'Responded to 9:00 PM voice alert promptly.' },

    { offset: 4, routine: dinnerRoutine, type: 'voice_prompted', score: 2, notes: 'Prompted by 8:00 PM voice alert. Ate meal.' },
    { offset: 4, routine: medRoutine, type: 'voice_prompted', score: 2, notes: 'Responded to voice alert.' },

    { offset: 3, routine: dinnerRoutine, type: 'voice_prompted', score: 2, notes: '4th consecutive day of voice prompting for evening meal.' },
    { offset: 3, routine: medRoutine, type: 'voice_prompted', score: 2, notes: 'Night medication taken after chime.' },

    // DAY 5 BREAKTHROUGH: Ate from self without waiting for voice alert!
    { offset: 2, routine: dinnerRoutine, type: 'self_initiated', score: 3, notes: 'Day 5 Progress: Eleanor ate evening meal independently before 8:00 PM voice alert sounded!' },
    { offset: 2, routine: medRoutine, type: 'voice_prompted', score: 2, notes: 'Night medication taken promptly.' },

    { offset: 1, routine: dinnerRoutine, type: 'self_initiated', score: 3, notes: 'Self-initiated dinner again independently.' },
    { offset: 1, routine: breakfastRoutine, type: 'self_initiated', score: 3, notes: 'Ate morning oatmeal independently.' },

    { offset: 0, routine: dinnerRoutine, type: 'self_initiated', score: 3, notes: 'Maintained independent meal habit today.' },
    { offset: 0, routine: breakfastRoutine, type: 'self_initiated', score: 3, notes: 'Breakfast completed autonomously.' }
  ];

  const insertCompletion = db.prepare(`
    INSERT OR REPLACE INTO routine_completions (routine_id, completed_date, notes, completion_type, autonomy_score)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const item of schedulePlan) {
    if (item.routine) {
      const dateStr = getDateOffset(item.offset);
      insertCompletion.run(item.routine.id, dateStr, item.notes, item.type, item.score);
    }
  }

  // Seed "Find" / Object Location Search Inquiries progression:
  // Decreasing from 6-7 searches down to 0-1 searches
  const insertAssistance = db.prepare(`
    INSERT INTO assistance_events (patient_id, difficulty_category, context, assistance_level, outcome, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  // Check if assistance events already seeded
  const countAssistance = db.prepare(`
    SELECT COUNT(*) as cnt FROM assistance_events WHERE patient_id = ? AND difficulty_category = 'object_location'
  `).get(patientId).cnt;

  if (countAssistance < 12) {
    const findFrequencies = [
      { offset: 6, count: 6, context: 'Searched for reading glasses, front door keys, and wool shawl multiple times.' },
      { offset: 5, count: 5, context: 'Inquired where reading glasses were left in bedroom.' },
      { offset: 4, count: 4, context: 'Looked for house keys and afternoon medicine box.' },
      { offset: 3, count: 3, context: 'Asked where glasses were kept.' },
      { offset: 2, count: 2, context: 'Located keys independently; only asked once for reading glasses.' },
      { offset: 1, count: 1, context: 'Single inquiry for glasses; retained keys and bag independently.' },
      { offset: 0, count: 0, context: 'Zero find inquiries today! Kept glasses in tray autonomously.' }
    ];

    for (const item of findFrequencies) {
      const dateStr = getDateOffset(item.offset);
      for (let i = 0; i < item.count; i++) {
        insertAssistance.run(
          patientId,
          'object_location',
          `${item.context} (Inquiry #${i + 1})`,
          item.count > 3 ? 3 : 2,
          'resolved',
          `${dateStr} 1${i}:15:00`
        );
      }
    }
  }
}

module.exports = { seedRecoveryProgress };
