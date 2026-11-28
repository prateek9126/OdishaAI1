const bcrypt = require('bcryptjs');
const { getDatabase, initDatabase } = require('../src/config/database');

function seedDatabase(db) {
  initDatabase(db);

  // Check if users already exist
  const existingUser = db.prepare('SELECT id FROM users LIMIT 1').get();
  if (existingUser) {
    return; // Already seeded
  }

  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync('DemoPassword123!', salt);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, ?)
  `);

  // 1. Create Patient User (Eleanor Vance)
  const patientRes = insertUser.run(
    'Eleanor Vance',
    'eleanor.vance@example.com',
    passwordHash,
    'patient'
  );
  const patientId = patientRes.lastInsertRowid;

  // Patient Profile
  db.prepare(`
    INSERT INTO patient_profiles (user_id, preferred_language, assistance_preferences, emergency_contact, attending_physician, date_of_birth)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    patientId,
    'en',
    JSON.stringify({
      preferred_level: 3,
      voice_speed: 'normal',
      high_contrast: false,
      font_size: 'normal',
      orientation_summary: true,
      medication_alerts: true
    }),
    'Sarah Jenkins (Daughter) - +1 (555) 234-5678',
    'Dr. Robert Hayes (Neurologist)',
    '1952-04-14'
  );

  // 2. Create Caregiver User (Sarah Jenkins)
  const caregiverRes = insertUser.run(
    'Sarah Jenkins',
    'sarah.jenkins@example.com',
    passwordHash,
    'caregiver'
  );
  const caregiverId = caregiverRes.lastInsertRowid;

  // 3. Link Caregiver to Patient
  db.prepare(`
    INSERT INTO caregiver_patients (caregiver_id, patient_id, status)
    VALUES (?, ?, 'active')
  `).run(caregiverId, patientId);

  // 4. Recognized People
  const insertPerson = db.prepare(`
    INSERT INTO people (patient_id, name, relationship, description, phone, last_interaction, notes, verification_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertPerson.run(
    patientId,
    'Sarah Jenkins',
    'Daughter & Primary Caregiver',
    'Primary point of contact for daily assistance, medical coordination, and grocery visits.',
    '+1 (555) 234-5678',
    'Yesterday at 4:30 PM (Dinner & Groceries)',
    'Visits every Tuesday and Sunday. Handles appointments and prescriptions.',
    'caregiver_verified'
  );

  insertPerson.run(
    patientId,
    'Leo Jenkins',
    'Grandson (Age 9)',
    'Eleanor\'s only grandchild. Attends Lincoln Elementary and loves chess.',
    'Via Sarah Jenkins',
    'Sunday, Nov 15 (Lakehouse Chess Game)',
    'Plays chess with white pieces. Brought homemade drawings.',
    'caregiver_verified'
  );

  insertPerson.run(
    patientId,
    'Dr. Robert Hayes',
    'Neurologist & Clinical Lead',
    'Attending clinical neurologist overseeing cognitive wellness care plan.',
    '+1 (555) 876-5432',
    'Clinic consultation on Nov 3, 2026',
    'Quarterly checkups at Portland Cognitive Wellness Center.',
    'evidence_supported'
  );

  insertPerson.run(
    patientId,
    'Maya Patel',
    'Visiting Physical Therapist',
    'Licensed physical therapist conducting weekly home mobility and balance training.',
    '+1 (555) 345-6789',
    'Thursday, Nov 12 at 11:00 AM',
    'Visits every Tuesday and Thursday for 15-minute gentle exercises.',
    'caregiver_verified'
  );

  insertPerson.run(
    patientId,
    'Marcus Vance',
    'Late Husband (1950 - 2022)',
    'Architect and avid watercolor painter. Married 44 years.',
    'N/A',
    'Memorial memory preserved',
    'Loved yellow tea roses and acoustic jazz music.',
    'evidence_supported'
  );

  // 5. Memories
  const insertMemory = db.prepare(`
    INSERT INTO memories (patient_id, title, description, category, event_date, source_type, source_reference, people_linked, verification_status, correction_history)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertMemory.run(
    patientId,
    'Family Sunday Dinner at Lakehouse',
    'Sarah brought homemade vegetable soup. Grandson Leo played chess with me on the porch and showed his school drawings.',
    'Family',
    '2026-11-15',
    'family_record',
    'Confirmed by Daughter Sarah via shared calendar & family photos',
    JSON.stringify(['Sarah Jenkins', 'Leo Jenkins']),
    'caregiver_verified',
    JSON.stringify([])
  );

  insertMemory.run(
    patientId,
    'Home Address & Key Safe Combination',
    'Residence is 42 Maplewood Avenue, Apartment 3B. Emergency keybox is mounted beside the garden gate.',
    'Places',
    '2026-10-01',
    'official_document',
    'Residential lease document & verified address registration',
    JSON.stringify(['Sarah Jenkins']),
    'evidence_supported',
    JSON.stringify([])
  );

  insertMemory.run(
    patientId,
    'Morning Prescription Regimen',
    'Donepezil 10mg and daily multivitamin with a full glass of water directly after morning oatmeal.',
    'Routine',
    '2026-11-10',
    'physician_prescription',
    'Prescription schedule uploaded by Dr. Robert Hayes',
    JSON.stringify(['Dr. Robert Hayes', 'Sarah Jenkins']),
    'evidence_supported',
    JSON.stringify([])
  );

  insertMemory.run(
    patientId,
    'Wedding Anniversary with Marcus',
    'Married Marcus Vance on June 12, 1978 at St. Jude\'s Chapel in Portland. Loved yellow roses and jazz music.',
    'Events',
    '1978-06-12',
    'archival_scan',
    'Physical photo album scan & marriage certificate',
    JSON.stringify(['Marcus Vance']),
    'evidence_supported',
    JSON.stringify([])
  );

  insertMemory.run(
    patientId,
    'Rose Garden Planting Plan',
    'Planted hybrid tea rose bulbs along the southern fence line. Needs light watering every Tuesday morning.',
    'Personal Experiences',
    '2026-11-16',
    'patient_voice_note',
    'Patient voice memo captured Nov 16, 2:15 PM',
    JSON.stringify(['Maya Patel']),
    'needs_review',
    JSON.stringify([
      {
        edited_at: '2026-11-16T15:30:00Z',
        author: 'System',
        note: 'Flagged for caregiver confirmation of watering schedule'
      }
    ])
  );

  insertMemory.run(
    patientId,
    'Physical Therapy Exercise Protocol',
    'Gentle ankle flexes and seated balance exercises for 15 minutes every Tuesday and Thursday with Maya.',
    'Personal Experiences',
    '2026-11-08',
    'clinical_notes',
    'Therapist session note signed by Maya Patel',
    JSON.stringify(['Maya Patel']),
    'caregiver_verified',
    JSON.stringify([])
  );

  // 6. Objects
  const insertObject = db.prepare(`
    INSERT INTO objects (patient_id, object_name, description, current_location, reminders, last_seen_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const obj1 = insertObject.run(
    patientId,
    'Reading Glasses',
    'Tortoiseshell reading glasses with +1.75 diopter lenses.',
    'Bedside Table, Master Bedroom',
    'Check before evening reading',
    '2026-11-18 08:42:00'
  ).lastInsertRowid;

  const obj2 = insertObject.run(
    patientId,
    'Front Door Keyring',
    'Brass keyring with apartment key and mail key tag.',
    'Wooden Key Tray, Hallway Console',
    'Ensure hooked before leaving house',
    '2026-11-18 07:10:00'
  ).lastInsertRowid;

  const obj3 = insertObject.run(
    patientId,
    'Daily Pill Organizer',
    '7-day AM/PM pill organizer with tactile braille markings.',
    'Kitchen Counter by Kettle',
    'Take with breakfast oatmeal',
    '2026-11-18 09:05:00'
  ).lastInsertRowid;

  const obj4 = insertObject.run(
    patientId,
    'Leather Handbag',
    'Brown leather handbag with shoulder strap containing emergency ID.',
    'Living Room Armchair',
    'Contains ID card and transit pass',
    '2026-11-17 18:30:00'
  ).lastInsertRowid;

  // Object History
  const insertHistory = db.prepare(`
    INSERT INTO object_history (object_id, location, recorded_at, source_type)
    VALUES (?, ?, ?, ?)
  `);

  insertHistory.run(obj1, 'Bedside Table, Master Bedroom', '2026-11-18 08:42:00', 'camera_scanner');
  insertHistory.run(obj1, 'Living Room Coffee Table', '2026-11-17 19:15:00', 'manual_entry');
  insertHistory.run(obj1, 'Kitchen Breakfast Bar', '2026-11-16 13:20:00', 'manual_entry');

  insertHistory.run(obj2, 'Wooden Key Tray, Hallway Console', '2026-11-18 07:10:00', 'sensor');
  insertHistory.run(obj2, 'Front Door Lock Exterior', '2026-11-17 17:40:00', 'manual_entry');

  insertHistory.run(obj3, 'Kitchen Counter by Kettle', '2026-11-18 09:05:00', 'manual_entry');
  insertHistory.run(obj3, 'Kitchen Counter by Kettle', '2026-11-17 08:50:00', 'manual_entry');

  insertHistory.run(obj4, 'Living Room Armchair', '2026-11-17 18:30:00', 'manual_entry');
  insertHistory.run(obj4, 'Hallway Coat Rack', '2026-11-15 18:00:00', 'manual_entry');

  // 7. Reminders
  const insertReminder = db.prepare(`
    INSERT INTO reminders (patient_id, title, description, reminder_time, status)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertReminder.run(
    patientId,
    'Morning Medication (Donepezil 10mg)',
    'Take with full glass of water and breakfast oatmeal.',
    '08:30 AM',
    'completed'
  );

  insertReminder.run(
    patientId,
    'Physical Therapy with Maya Patel',
    'Gentle balance and mobility exercises in the living room.',
    '11:00 AM',
    'pending'
  );

  insertReminder.run(
    patientId,
    'Afternoon Check-in Call with Sarah',
    'Quick phone check-in regarding weekend dinner plans.',
    '02:00 PM',
    'pending'
  );

  insertReminder.run(
    patientId,
    'Evening Hydration & Garden Walk',
    'Drink a glass of water and take a 10-minute courtyard walk.',
    '05:30 PM',
    'pending'
  );

  // 8. Assistance Events (Cognitive Difficulty Profiling)
  const insertAssistance = db.prepare(`
    INSERT INTO assistance_events (patient_id, difficulty_category, context, assistance_level, outcome, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const event1 = insertAssistance.run(
    patientId,
    'object_location',
    'Inquired where reading glasses were left in master bedroom.',
    3,
    'resolved',
    '2026-11-18 08:45:00'
  ).lastInsertRowid;

  const event2 = insertAssistance.run(
    patientId,
    'task_routine',
    'Checked whether morning Donepezil medication had been taken.',
    2,
    'resolved',
    '2026-11-18 08:32:00'
  ).lastInsertRowid;

  const event3 = insertAssistance.run(
    patientId,
    'person_recall',
    'Asked for identification of visitor visiting this afternoon (Sarah).',
    3,
    'resolved',
    '2026-11-17 16:10:00'
  ).lastInsertRowid;

  const event4 = insertAssistance.run(
    patientId,
    'object_location',
    'Looked for front door keyring before opening door.',
    2,
    'resolved',
    '2026-11-17 11:20:00'
  ).lastInsertRowid;

  const event5 = insertAssistance.run(
    patientId,
    'event_recall',
    'Recalled lakehouse Sunday dinner chess game with grandson Leo.',
    3,
    'resolved',
    '2026-11-16 14:30:00'
  ).lastInsertRowid;

  const event6 = insertAssistance.run(
    patientId,
    'object_location',
    'Repeated inquiry regarding reading glasses placement.',
    3,
    'resolved',
    '2026-11-15 19:10:00'
  ).lastInsertRowid;

  // 9. Caregiver Feedback
  const insertFeedback = db.prepare(`
    INSERT INTO caregiver_feedback (patient_id, assistance_event_id, feedback, correction)
    VALUES (?, ?, ?, ?)
  `);

  insertFeedback.run(
    patientId,
    event1,
    'Accurate location resolution. Glasses were indeed found on bedside table.',
    'Reminded Eleanor to keep them in tray.'
  );

  insertFeedback.run(
    patientId,
    event3,
    'Helpful relationship cue. Eleanor recognized Sarah immediately upon arrival.',
    null
  );

  // 10. Daily Routines (Phase 6)
  const insertRoutine = db.prepare(`
    INSERT INTO routines (patient_id, title, description, routine_type, scheduled_time, days_of_week, is_caregiver_approved, is_paused)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const r1 = insertRoutine.run(patientId, 'Morning Prescription Regimen', 'Donepezil 10mg and daily multivitamin with oatmeal and full glass of water. Informational reminder.', 'medication', '08:30', '["mon","tue","wed","thu","fri","sat","sun"]', 1, 0).lastInsertRowid;
  const r2 = insertRoutine.run(patientId, 'Porch Walk & Fresh Air', 'Gentle 15-minute garden stroll along the rose fence.', 'morning', '09:30', '["mon","tue","wed","thu","fri","sat","sun"]', 1, 0).lastInsertRowid;
  const r3 = insertRoutine.run(patientId, 'Nutritious Lunch & Water', 'Balanced lunch and full tumbler of warm water.', 'meal', '12:30', '["mon","tue","wed","thu","fri","sat","sun"]', 1, 0).lastInsertRowid;
  const r4 = insertRoutine.run(patientId, 'Afternoon Tea & Family Chat', 'Cardamom tea with visiting daughter Sarah or grandson Rahul.', 'activity', '16:00', '["tue","thu","sat","sun"]', 1, 0).lastInsertRowid;
  const r5 = insertRoutine.run(patientId, 'Evening Reading in Study', 'Reading classic literature or photo album reviewing.', 'evening', '18:00', '["mon","tue","wed","thu","fri","sat","sun"]', 1, 0).lastInsertRowid;
  const r6 = insertRoutine.run(patientId, 'Evening Prescribed Routine', 'Evening calcium supplement with chamomile tea.', 'medication', '20:30', '["mon","tue","wed","thu","fri","sat","sun"]', 1, 0).lastInsertRowid;

  // Mark 1 routine completed today for realistic activity tracking
  const todayDate = new Date().toISOString().split('T')[0];
  db.prepare(`
    INSERT OR IGNORE INTO routine_completions (routine_id, completed_date, notes)
    VALUES (?, ?, ?)
  `).run(r1, todayDate, 'Taken with breakfast oatmeal.');

  // 11. Smart Reminders (Phase 6)
  const insertSmartReminder = db.prepare(`
    INSERT INTO smart_reminders (patient_id, title, description, reminder_type, scheduled_time, status, linked_memory_id, created_by_role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertSmartReminder.run(
    patientId,
    'Grandson Rahul Visiting Today',
    'Rahul is visiting at 2:00 PM. He is your 24-year-old grandson and software engineer.',
    'event_based',
    `${todayDate} 14:00`,
    'pending',
    mem1,
    'caregiver_created'
  );

  insertSmartReminder.run(
    patientId,
    'Dr. Hayes Neurologist Consultation',
    'Follow-up visit at Maple Medical Center at 10:30 AM.',
    'scheduled',
    '2026-11-20 10:30',
    'pending',
    mem3,
    'caregiver_created'
  );

  // 12. In-App Notifications (Phase 6)
  const insertNotification = db.prepare(`
    INSERT INTO notifications (patient_id, title, message, category, related_id, is_read, is_dismissed)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertNotification.run(
    patientId,
    'Family Visit Today: Rahul',
    'Rahul is expected to visit you this afternoon. He is your grandson.',
    'event',
    'event_rahul_visit',
    0,
    0
  );

  insertNotification.run(
    patientId,
    'Morning Routine Scheduled',
    'Your morning prescription routine was scheduled for 8:30 AM.',
    'routine',
    String(r1),
    1,
    0
  );

  // 13. Audit Log
  db.prepare(`
    INSERT INTO audit_logs (user_id, action, resource_type, resource_id)
    VALUES (?, 'SYSTEM_SEED', 'database', 'masthishq_initial_seed')
  `).run(patientId);

  // Phase 8 Enhancements (Rahul, Multimodal, Verification Records)
  try {
    const { seedPhase8 } = require('./phase8_seed');
    seedPhase8(db);
  } catch (err) {
    // Continue if phase8 seed not reachable
  }

  // Phase 9: Family Memory Tree Seed
  try {
    const { seedFamilyTree } = require('./family_tree_seed');
    seedFamilyTree(db);
  } catch (err) {
    // Continue if family tree seed not reachable
  }

  // Voice-Based Object Location Memory System Seed
  try {
    const { seedVoiceObjectLocations } = require('./voice_objects_seed');
    seedVoiceObjectLocations(db);
  } catch (err) {
    // Continue if voice objects seed not reachable
  }
}

if (require.main === module) {
  const db = getDatabase();
  seedDatabase(db);
  console.log('Database initialized and seeded successfully.');
}

module.exports = {
  seedDatabase
};
