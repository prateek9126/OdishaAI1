const { getDatabase } = require('../config/database');
const FamilyMeeting = require('../models/FamilyMeeting');

function seedFamilyMeetings(customDb = null) {
  const db = customDb || getDatabase();

  // 1. Ensure avatar URLs for Eleanor's family members in `people` table
  const avatarMap = {
    'sarah jenkins': 'assets/avatars/sarah_jenkins.svg',
    'sarah j.': 'assets/avatars/sarah_jenkins.svg',
    'leo jenkins': 'assets/avatars/leo_jenkins.svg',
    'marcus vance': 'assets/avatars/marcus_vance.svg',
    'oliver vance': 'assets/avatars/oliver_vance.svg',
    'arthur vance': 'assets/avatars/arthur_vance.svg',
    'clara vance': 'assets/avatars/clara_vance.svg',
    'george vance': 'assets/avatars/george_vance.svg',
    'miriam vance': 'assets/avatars/miriam_vance.svg',
    'rahul': 'assets/avatars/rahul.svg'
  };

  const updateAvatarStmt = db.prepare(`
    UPDATE people SET photo_url = ?
    WHERE patient_id = 1 AND LOWER(TRIM(name)) = ? AND (photo_url IS NULL OR photo_url = '')
  `);

  for (const [name, url] of Object.entries(avatarMap)) {
    updateAvatarStmt.run(url, name);
  }

  // 2. Check if family meetings already exist for patient 1
  const existingCount = db.prepare('SELECT COUNT(*) as count FROM family_meetings WHERE patient_id = 1').get();
  if (existingCount && existingCount.count > 0) {
    return { seeded: false, count: existingCount.count };
  }

  // Find IDs of family members
  function findPersonId(namePart) {
    const row = db.prepare('SELECT id FROM people WHERE patient_id = 1 AND name LIKE ? LIMIT 1').get(`%${namePart}%`);
    return row ? row.id : null;
  }

  const sarahId = findPersonId('Sarah');
  const leoId = findPersonId('Leo');
  const oliverId = findPersonId('Oliver');
  const rahulId = findPersonId('Rahul');

  const meetingsToSeed = [
    {
      patient_id: 1,
      title: 'Sunday Afternoon Tea & Memory Album Review',
      purpose: 'Family Visit & Memory Review',
      description: 'Weekly family afternoon gathering to review old family vacation photographs and enjoy chamomile tea in the sunroom.',
      meeting_date: '2026-11-22',
      meeting_time: '15:30',
      duration_minutes: 75,
      location: 'Sunroom & Garden Patio, 42 Maplewood Ave',
      status: 'scheduled',
      notes: 'Sarah is bringing Leo’s latest school art drawing. Review the 1982 coastal trip photographs.',
      created_by: 2, // Caregiver Sarah
      participant_ids: [sarahId, leoId].filter(Boolean)
    },
    {
      patient_id: 1,
      title: 'Quarterly Neurological Consultation & Care Review',
      purpose: 'Medical Consultation',
      description: 'Regular clinical review with Dr. Robert Hayes to evaluate cognitive stability, memory retrieval patterns, and routine adherence.',
      meeting_date: '2026-11-26',
      meeting_time: '10:30',
      duration_minutes: 60,
      location: 'St. Jude Memory Clinic, Suite 302',
      status: 'scheduled',
      notes: 'Review recent voice object memory logs and sleep patterns.',
      created_by: 2,
      participant_ids: [sarahId, oliverId].filter(Boolean)
    },
    {
      patient_id: 1,
      title: 'Weekend Chess & Garden Walk',
      purpose: 'Social & Cognitive Engagement',
      description: 'Afternoon chess match with Oliver in the garden arbor, followed by evening tea and conversation with Rahul.',
      meeting_date: '2026-11-29',
      meeting_time: '14:00',
      duration_minutes: 90,
      location: 'Garden Arbor, 42 Maplewood Ave',
      status: 'scheduled',
      notes: 'Set up the wooden chess board in the shade. Rahul sharing university project highlights.',
      created_by: 1, // Eleanor
      participant_ids: [oliverId, rahulId].filter(Boolean)
    },
    {
      patient_id: 1,
      title: 'Family Sunday Dinner & Storytelling',
      purpose: 'Family Gathering',
      description: 'Family dinner reminiscing about early summers in Maine with Marcus and the children.',
      meeting_date: '2026-11-15',
      meeting_time: '17:00',
      duration_minutes: 120,
      location: 'Dining Room, 42 Maplewood Ave',
      status: 'completed',
      notes: 'Eleanor recalled the 1978 road trip with Marcus with great clarity. Leo showed his drawing of the cottage.',
      created_by: 2,
      participant_ids: [sarahId, leoId, oliverId].filter(Boolean)
    },
    {
      patient_id: 1,
      title: 'Physical Therapy Routine Review',
      purpose: 'Physical Wellness',
      description: 'Home rehabilitation balance exercises and joint flexibility check.',
      meeting_date: '2026-11-10',
      meeting_time: '11:00',
      duration_minutes: 60,
      location: 'Home Rehabilitation Room',
      status: 'completed',
      notes: 'Completed 20 minutes of gentle gait training and resistance band stretches without difficulty.',
      created_by: 2,
      participant_ids: [sarahId].filter(Boolean)
    }
  ];

  for (const m of meetingsToSeed) {
    FamilyMeeting.create(m);
  }

  return { seeded: true, count: meetingsToSeed.length };
}

module.exports = { seedFamilyMeetings };
