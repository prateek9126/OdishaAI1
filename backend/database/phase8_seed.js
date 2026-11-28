const { getDatabase } = require('../src/config/database');

function seedPhase8(db) {
  if (!db) db = getDatabase();

  // 1. Ensure Rahul is in people for Eleanor (patient 1)
  const existingRahul = db.prepare('SELECT * FROM people WHERE patient_id = 1 AND name = ?').get('Rahul');
  let rahulPersonId;
  if (!existingRahul) {
    const res = db.prepare(`
      INSERT INTO people (patient_id, name, relationship, description, phone, last_interaction, notes, verification_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Rahul',
      'Grandson',
      "Eleanor's eldest grandson, 24-year-old software engineer in Portland.",
      '+1 (555) 456-7890',
      'Thursday, Nov 12 (Afternoon Tea Visit)',
      'Visits on alternate Thursdays. Brought old photo album.',
      'caregiver_verified'
    );
    rahulPersonId = res.lastInsertRowid;
    console.log('[Phase 8 Seed] Inserted Rahul in people table with ID:', rahulPersonId);

    // Enrol mock face descriptor
    const mockVector = JSON.stringify(new Array(128).fill(0.088));
    db.prepare(`
      INSERT INTO face_enrollments (person_id, feature_vector, confidence_threshold, consent_obtained)
      VALUES (?, ?, 0.75, 1)
    `).run(rahulPersonId, mockVector);
    console.log('[Phase 8 Seed] Enrolled Rahul face features.');
  } else {
    rahulPersonId = existingRahul.id;
  }

  // 2. Ensure Rahul's visit memory is in memories for Eleanor
  const existingMem = db.prepare('SELECT * FROM memories WHERE patient_id = 1 AND title = ?').get('Family Gathering with Rahul');
  let rahulMemId;
  if (!existingMem) {
    const memRes = db.prepare(`
      INSERT INTO memories (patient_id, title, description, category, event_date, source_type, source_reference, people_linked, media_url, media_type, verification_status, correction_history)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Family Gathering with Rahul',
      'Rahul visited on 12 November for an afternoon tea and family gathering. We looked through old family photo albums and had tea on the veranda. There is also a photograph associated with that event.',
      'Family',
      '2026-11-12',
      'family_record',
      'Verified by Daughter Sarah; photo album recorded',
      JSON.stringify(['Rahul']),
      '/uploads/family_gathering_rahul_nov12.jpg',
      'image/jpeg',
      'caregiver_verified',
      JSON.stringify([])
    );
    rahulMemId = memRes.lastInsertRowid;
    console.log('[Phase 8 Seed] Inserted Rahul visit memory with ID:', rahulMemId);
  } else {
    rahulMemId = existingMem.id;
  }

  // 3. Ensure contradictory records exist for Scenario 5 (Contradictory Memory verification)
  const existingContradictionA = db.prepare("SELECT * FROM memories WHERE patient_id = 1 AND title = 'Annual Summer Garden Party' AND event_date = '2026-07-15'").get();
  if (!existingContradictionA) {
    db.prepare(`
      INSERT INTO memories (patient_id, title, description, category, event_date, source_type, source_reference, people_linked, verification_status, correction_history)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Annual Summer Garden Party',
      'Annual summer garden party with Sarah, neighbors, and tea in the courtyard.',
      'Events',
      '2026-07-15',
      'family_record',
      'Sarah shared calendar note',
      JSON.stringify(['Sarah Jenkins']),
      'caregiver_verified',
      JSON.stringify([])
    );
  }

  const existingContradictionB = db.prepare("SELECT * FROM memories WHERE patient_id = 1 AND title = 'Annual Summer Garden Party' AND event_date = '2026-07-28'").get();
  if (!existingContradictionB) {
    db.prepare(`
      INSERT INTO memories (patient_id, title, description, category, event_date, source_type, source_reference, people_linked, verification_status, correction_history)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Annual Summer Garden Party',
      'Annual summer garden party notes indicating late July gathering.',
      'Events',
      '2026-07-28',
      'patient_journal',
      'Handwritten calendar entry',
      JSON.stringify(['Sarah Jenkins']),
      'needs_review',
      JSON.stringify([{
        edited_at: new Date().toISOString(),
        author: 'System',
        note: 'Flagged for conflicting date verification'
      }])
    );
  }

  // 4. Ensure patient preferences in patient_profiles includes Phase 8 assistance modes
  const profile = db.prepare('SELECT assistance_preferences FROM patient_profiles WHERE user_id = 1').get();
  let currentPrefs = {};
  if (profile && profile.assistance_preferences) {
    try { currentPrefs = JSON.parse(profile.assistance_preferences); } catch (e) {}
  }
  const updatedPrefs = {
    ...currentPrefs,
    assistance_mode: currentPrefs.assistance_mode || 'contextual',
    preferred_response_length: currentPrefs.preferred_response_length || 'standard',
    preferred_input_mode: currentPrefs.preferred_input_mode || 'text',
    preferred_language: currentPrefs.preferred_language || 'en',
    caregiver_approved_preferences: true
  };
  db.prepare('UPDATE patient_profiles SET assistance_preferences = ? WHERE user_id = 1').run(JSON.stringify(updatedPrefs));
  console.log('[Phase 8 Seed] Updated patient assistance preferences for Eleanor Vance.');
}

if (require.main === module) {
  const db = getDatabase();
  seedPhase8(db);
  console.log('[Phase 8 Seed] Complete.');
}

module.exports = { seedPhase8 };
