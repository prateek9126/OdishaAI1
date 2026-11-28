/**
 * Masthishq — Voice Object Location Seed Data
 * Seeds historical location logs and voice interactions for Eleanor Vance
 */

const { getDatabase } = require('../src/config/database');
const logger = require('../src/utils/logger');

function seedVoiceObjectLocations(dbInstance = null) {
  const db = dbInstance || getDatabase();

  const eleanor = db.prepare("SELECT id FROM users WHERE email = 'eleanor.vance@example.com'").get();
  if (!eleanor) {
    logger.warn('[VoiceObjectSeed] Eleanor Vance not found, skipping voice objects seed.');
    return;
  }
  const patientId = eleanor.id;

  // Check if already seeded
  const existing = db.prepare('SELECT COUNT(*) as count FROM object_location_logs WHERE patient_id = ?').get(patientId);
  if (existing && existing.count > 0) {
    logger.info(`[VoiceObjectSeed] Object location logs already populated (${existing.count} records).`);
    return;
  }

  // Get existing objects
  const glassesObj = db.prepare("SELECT id FROM objects WHERE patient_id = ? AND LOWER(object_name) LIKE '%glasses%'").get(patientId);
  const keysObj = db.prepare("SELECT id FROM objects WHERE patient_id = ? AND LOWER(object_name) LIKE '%key%'").get(patientId);
  const medicineObj = db.prepare("SELECT id FROM objects WHERE patient_id = ? AND LOWER(object_name) LIKE '%medicine%' OR LOWER(object_name) LIKE '%pill%'").get(patientId);
  const walletObj = db.prepare("SELECT id FROM objects WHERE patient_id = ? AND LOWER(object_name) LIKE '%handbag%' OR LOWER(object_name) LIKE '%wallet%'").get(patientId);

  const insertLog = db.prepare(`
    INSERT INTO object_location_logs (
      patient_id, object_id, object_name, location, room, additional_details,
      speaker_id, speaker_name, update_source, action, verification_status,
      previous_location, raw_transcript, confidence, is_latest, timestamp, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Glasses history:
  insertLog.run(
    patientId,
    glassesObj ? glassesObj.id : null,
    'glasses',
    'Kitchen Breakfast Bar',
    'Kitchen',
    'Placed during afternoon tea',
    patientId,
    'Eleanor Vance',
    'voice',
    'PLACED',
    'verified',
    null,
    'I have kept my glasses on the kitchen counter.',
    0.95,
    0,
    '2026-11-16 13:20:00',
    '2026-11-16 13:20:00'
  );

  insertLog.run(
    patientId,
    glassesObj ? glassesObj.id : null,
    'glasses',
    'Living Room Coffee Table',
    'Living Room',
    'Moved for evening book reading',
    patientId,
    'Eleanor Vance',
    'voice',
    'MOVED',
    'verified',
    'Kitchen Breakfast Bar',
    'I moved my glasses from the kitchen to the living room coffee table.',
    0.96,
    0,
    '2026-11-17 19:15:00',
    '2026-11-17 19:15:00'
  );

  insertLog.run(
    patientId,
    glassesObj ? glassesObj.id : null,
    'glasses',
    'bedroom table',
    'bedroom',
    'Placed on master bedroom bedside table before sleep',
    patientId,
    'Eleanor Vance',
    'voice',
    'PLACED',
    'verified',
    'Living Room Coffee Table',
    'I have kept my glasses on the bedroom table.',
    0.98,
    1, // Latest valid location
    '2026-11-18 08:30:00',
    '2026-11-18 08:30:00'
  );

  // Keys history:
  insertLog.run(
    patientId,
    keysObj ? keysObj.id : null,
    'keys',
    'Front Door Exterior Lock',
    'Entryway',
    'Left in door temporarily',
    patientId,
    'Eleanor Vance',
    'voice',
    'PLACED',
    'verified',
    null,
    'My keys are near the television.',
    0.92,
    0,
    '2026-11-17 17:40:00',
    '2026-11-17 17:40:00'
  );

  insertLog.run(
    patientId,
    keysObj ? keysObj.id : null,
    'keys',
    'near the television',
    'living room',
    'Set on the media console beside TV',
    patientId,
    'Eleanor Vance',
    'voice',
    'PLACED',
    'verified',
    'Front Door Exterior Lock',
    'My keys are near the television.',
    0.96,
    1, // Latest
    '2026-11-18 07:10:00',
    '2026-11-18 07:10:00'
  );

  // Medicine history:
  insertLog.run(
    patientId,
    medicineObj ? medicineObj.id : null,
    'medicine',
    'bedroom drawer',
    'bedroom',
    'Stored inside top nightstand drawer',
    patientId,
    'Eleanor Vance',
    'voice',
    'PLACED',
    'verified',
    null,
    'I put my medicine inside the bedroom drawer.',
    0.97,
    1, // Latest
    '2026-11-18 09:05:00',
    '2026-11-18 09:05:00'
  );

  // Wallet history:
  insertLog.run(
    patientId,
    walletObj ? walletObj.id : null,
    'wallet',
    'living room',
    'living room',
    'Moved from bedroom to living room armchair',
    patientId,
    'Eleanor Vance',
    'voice',
    'MOVED',
    'verified',
    'bedroom',
    'I moved my wallet from the bedroom to the living room.',
    0.97,
    1, // Latest
    '2026-11-17 18:30:00',
    '2026-11-17 18:30:00'
  );

  logger.info('[VoiceObjectSeed] Successfully seeded 7 object location audit logs for Eleanor Vance.');
}

module.exports = { seedVoiceObjectLocations };
