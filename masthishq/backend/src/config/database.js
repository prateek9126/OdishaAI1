const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('./index');

let dbInstance = null;

function getDatabase(customPath = null) {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = customPath || config.databasePath;
  const dbDir = path.dirname(dbPath);

  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new Database(dbPath);

  // Enable foreign keys and WAL mode for better concurrency
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  if (!customPath) {
    dbInstance = db;
  }

  return db;
}

function initDatabase(db) {
  db.exec(`
    -- Users Table
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('patient', 'caregiver', 'admin')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Patient Profiles
    CREATE TABLE IF NOT EXISTS patient_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      preferred_language TEXT DEFAULT 'en',
      assistance_preferences TEXT DEFAULT '{"preferred_level": 3, "voice_speed": "normal", "high_contrast": false}',
      emergency_contact TEXT,
      attending_physician TEXT,
      date_of_birth TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Caregiver to Patient Authorization Link
    CREATE TABLE IF NOT EXISTS caregiver_patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caregiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT DEFAULT 'active' CHECK(status IN ('active', 'pending', 'revoked')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(caregiver_id, patient_id)
    );

    -- Recognized People
    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      description TEXT,
      phone TEXT,
      last_interaction TEXT,
      notes TEXT,
      verification_status TEXT DEFAULT 'unverified' CHECK(verification_status IN ('unverified', 'caregiver_verified', 'evidence_supported', 'needs_review')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Memories
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Family', 'Events', 'Places', 'Personal Experiences', 'Routine')),
      event_date TEXT,
      source_type TEXT NOT NULL DEFAULT 'patient_report',
      source_reference TEXT,
      people_linked TEXT DEFAULT '[]',
      verification_status TEXT DEFAULT 'unverified' CHECK(verification_status IN ('unverified', 'caregiver_verified', 'evidence_supported', 'needs_review')),
      correction_history TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Objects
    CREATE TABLE IF NOT EXISTS objects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      object_name TEXT NOT NULL,
      description TEXT,
      current_location TEXT NOT NULL,
      reminders TEXT,
      last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Object Location History
    CREATE TABLE IF NOT EXISTS object_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      object_id INTEGER NOT NULL REFERENCES objects(id) ON DELETE CASCADE,
      location TEXT NOT NULL,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      source_type TEXT NOT NULL DEFAULT 'manual_entry' CHECK(source_type IN ('manual_entry', 'camera_scanner', 'sensor', 'caregiver_update'))
    );

    -- Reminders
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      reminder_time TEXT NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'dismissed')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Assistance Events (Cognitive Difficulty Profiling)
    CREATE TABLE IF NOT EXISTS assistance_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      difficulty_category TEXT NOT NULL CHECK(difficulty_category IN ('person_recall', 'object_location', 'event_recall', 'task_routine', 'general_orientation')),
      context TEXT NOT NULL,
      assistance_level INTEGER NOT NULL CHECK(assistance_level IN (1, 2, 3)),
      outcome TEXT NOT NULL CHECK(outcome IN ('resolved', 'partially_resolved', 'unresolved', 'caregiver_notified')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Caregiver Feedback & Corrections on Assistance Events
    CREATE TABLE IF NOT EXISTS caregiver_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assistance_event_id INTEGER REFERENCES assistance_events(id) ON DELETE SET NULL,
      feedback TEXT NOT NULL,
      correction TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Audit Logs
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 3: Semantic Vector Embeddings for RAG Memory Retrieval
    CREATE TABLE IF NOT EXISTS memory_embeddings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL CHECK(entity_type IN ('memory', 'person', 'object', 'reminder')),
      entity_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      embedding TEXT NOT NULL,
      metadata TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 3: Personal Knowledge Graph Nodes
    CREATE TABLE IF NOT EXISTS graph_nodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      node_type TEXT NOT NULL CHECK(node_type IN ('Person', 'Object', 'Event', 'Place', 'Date', 'Category')),
      name TEXT NOT NULL,
      attributes TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 3: Personal Knowledge Graph Edges (Relationships)
    CREATE TABLE IF NOT EXISTS graph_edges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_node_id INTEGER NOT NULL REFERENCES graph_nodes(id) ON DELETE CASCADE,
      target_node_id INTEGER NOT NULL REFERENCES graph_nodes(id) ON DELETE CASCADE,
      relationship TEXT NOT NULL,
      weight REAL DEFAULT 1.0,
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 3: Biometric Face Enrollments (Feature vectors, consent preserved)
    CREATE TABLE IF NOT EXISTS face_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER UNIQUE NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      feature_vector TEXT NOT NULL,
      confidence_threshold REAL DEFAULT 0.75,
      consent_obtained INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 6: Daily Routines Engine
    CREATE TABLE IF NOT EXISTS routines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      routine_type TEXT NOT NULL CHECK(routine_type IN ('morning', 'medication', 'meal', 'appointment', 'activity', 'evening', 'task')),
      scheduled_time TEXT NOT NULL,
      days_of_week TEXT DEFAULT '["mon","tue","wed","thu","fri","sat","sun"]',
      is_caregiver_approved INTEGER DEFAULT 1,
      is_paused INTEGER DEFAULT 0,
      voice_announcement TEXT,
      spoken_language TEXT DEFAULT 'en',
      is_voice_enabled INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 6: Routine Task Daily Completion Records
    CREATE TABLE IF NOT EXISTS routine_completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      routine_id INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
      completed_date TEXT NOT NULL,
      completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      notes TEXT,
      completion_type TEXT DEFAULT 'voice_prompted',
      autonomy_score INTEGER DEFAULT 1,
      UNIQUE(routine_id, completed_date)
    );

    -- Phase 6: Smart Memory Reminders
    CREATE TABLE IF NOT EXISTS smart_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      reminder_type TEXT NOT NULL CHECK(reminder_type IN ('scheduled', 'event_based', 'caregiver_created', 'patient_created', 'object_prompt')),
      scheduled_time TEXT NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'dismissed')),
      linked_memory_id INTEGER REFERENCES memories(id) ON DELETE SET NULL,
      is_recurring INTEGER DEFAULT 0,
      created_by_role TEXT DEFAULT 'patient',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 6: In-App & Proactive Notification System
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('routine', 'memory', 'event', 'object', 'caregiver', 'system')),
      related_id TEXT,
      is_read INTEGER DEFAULT 0,
      is_dismissed INTEGER DEFAULT 0,
      scheduled_for DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 6: Caregiver Memory Contributions & Provenance
    CREATE TABLE IF NOT EXISTS caregiver_contributions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caregiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      contribution_type TEXT NOT NULL CHECK(contribution_type IN ('memory', 'routine', 'correction', 'photo', 'voice_note')),
      item_id INTEGER,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 7: Predictive Cognitive Assistance Suggestions
    CREATE TABLE IF NOT EXISTS predictive_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      suggestion_type TEXT NOT NULL CHECK(suggestion_type IN ('family_visit', 'upcoming_appointment', 'frequent_object', 'routine_prompt', 'recurring_event')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      context_data TEXT DEFAULT '{}',
      suggested_memory_id INTEGER REFERENCES memories(id) ON DELETE SET NULL,
      is_dismissed INTEGER DEFAULT 0,
      is_accepted INTEGER DEFAULT 0,
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 7: Environmental Context Awareness Scans
    CREATE TABLE IF NOT EXISTS environmental_scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scene_description TEXT NOT NULL,
      detected_objects TEXT DEFAULT '[]',
      detected_belongings TEXT DEFAULT '[]',
      room_hint TEXT,
      scan_image_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 7: Context-Aware Conversation Memory Sessions
    CREATE TABLE IF NOT EXISTS conversation_contexts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      active_entity_type TEXT,
      active_entity_id INTEGER,
      active_entity_name TEXT,
      last_query TEXT,
      last_response TEXT,
      context_metadata TEXT DEFAULT '{}',
      expires_at DATETIME,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 7: Memory Gap & Uncertainty Review Records
    CREATE TABLE IF NOT EXISTS uncertainty_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      uncertainty_type TEXT NOT NULL CHECK(uncertainty_type IN ('missing_memory', 'unverified_only', 'ambiguous_entity', 'conflicting_dates', 'low_vision_confidence', 'ambiguous_query')),
      query_or_context TEXT NOT NULL,
      details TEXT NOT NULL,
      clarification_prompt TEXT,
      candidates TEXT DEFAULT '[]',
      resolution_status TEXT DEFAULT 'pending' CHECK(resolution_status IN ('pending', 'clarified_by_patient', 'resolved_by_caregiver', 'dismissed')),
      resolution_notes TEXT,
      resolved_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 8: Memory Conflicts, Duplicates & Audit Records
    CREATE TABLE IF NOT EXISTS memory_conflicts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      memory_id_a INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
      memory_id_b INTEGER REFERENCES memories(id) ON DELETE SET NULL,
      conflict_type TEXT NOT NULL CHECK(conflict_type IN ('conflicting_dates', 'duplicate_memory', 'conflicting_details', 'missing_evidence')),
      description TEXT NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'resolved', 'dismissed')),
      resolution_notes TEXT,
      resolved_by INTEGER REFERENCES users(id),
      resolved_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Phase 9: Family Memory Tree Relationships & Graph Connections
    CREATE TABLE IF NOT EXISTS family_relationships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      person_id_a INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      person_id_b INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      relationship_type TEXT NOT NULL,
      relation_label TEXT NOT NULL,
      generation_offset INTEGER DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Family Meetings & Scheduled Care Visits
    CREATE TABLE IF NOT EXISTS family_meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      purpose TEXT,
      meeting_date TEXT NOT NULL,
      meeting_time TEXT NOT NULL,
      duration_minutes INTEGER DEFAULT 60,
      location TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'completed', 'rescheduled', 'cancelled')),
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS family_meeting_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id INTEGER NOT NULL REFERENCES family_meetings(id) ON DELETE CASCADE,
      person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      role TEXT DEFAULT 'participant',
      status TEXT DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'tentative', 'declined')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(meeting_id, person_id)
    );

    -- Voice-Based Object Location Memory Logs & Full Audit Trail
    CREATE TABLE IF NOT EXISTS object_location_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      object_id INTEGER REFERENCES objects(id) ON DELETE SET NULL,
      object_name TEXT NOT NULL,
      location TEXT NOT NULL,
      room TEXT,
      additional_details TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      speaker_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      speaker_name TEXT,
      update_source TEXT NOT NULL DEFAULT 'voice' CHECK(update_source IN ('voice', 'manual', 'camera', 'caregiver', 'sensor')),
      action TEXT DEFAULT 'PLACED' CHECK(action IN ('PLACED', 'MOVED', 'RETRIEVED', 'MISSING', 'USED', 'UNCERTAIN', 'CORRECTED')),
      verification_status TEXT DEFAULT 'verified' CHECK(verification_status IN ('verified', 'unverified', 'needs_confirmation', 'outdated')),
      previous_location TEXT,
      raw_transcript TEXT,
      confidence REAL DEFAULT 0.95,
      is_latest INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Performance & Query Indexes
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_patient_profiles_user ON patient_profiles(user_id);
    CREATE INDEX IF NOT EXISTS idx_caregiver_patients ON caregiver_patients(caregiver_id, patient_id);
    CREATE INDEX IF NOT EXISTS idx_people_patient ON people(patient_id);
    CREATE INDEX IF NOT EXISTS idx_memories_patient ON memories(patient_id);
    CREATE INDEX IF NOT EXISTS idx_memories_status ON memories(verification_status);
    CREATE INDEX IF NOT EXISTS idx_objects_patient ON objects(patient_id);
    CREATE INDEX IF NOT EXISTS idx_object_history_obj ON object_history(object_id);
    CREATE INDEX IF NOT EXISTS idx_reminders_patient ON reminders(patient_id);
    CREATE INDEX IF NOT EXISTS idx_assistance_events_patient ON assistance_events(patient_id);
    CREATE INDEX IF NOT EXISTS idx_assistance_events_category ON assistance_events(difficulty_category);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_embeddings_patient ON memory_embeddings(patient_id, entity_type);
    CREATE INDEX IF NOT EXISTS idx_graph_nodes_patient ON graph_nodes(patient_id, node_type);
    CREATE INDEX IF NOT EXISTS idx_graph_edges_patient ON graph_edges(patient_id, source_node_id, target_node_id);
    CREATE INDEX IF NOT EXISTS idx_face_enrollments_person ON face_enrollments(person_id);
    CREATE INDEX IF NOT EXISTS idx_routines_patient ON routines(patient_id);
    CREATE INDEX IF NOT EXISTS idx_routine_completions_routine ON routine_completions(routine_id, completed_date);
    CREATE INDEX IF NOT EXISTS idx_smart_reminders_patient ON smart_reminders(patient_id, status);
    CREATE INDEX IF NOT EXISTS idx_notifications_patient ON notifications(patient_id, is_read, is_dismissed);
    CREATE INDEX IF NOT EXISTS idx_caregiver_contributions ON caregiver_contributions(caregiver_id, patient_id);
    CREATE INDEX IF NOT EXISTS idx_predictive_suggestions_patient ON predictive_suggestions(patient_id, is_dismissed);
    CREATE INDEX IF NOT EXISTS idx_environmental_scans_patient ON environmental_scans(patient_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_contexts_patient ON conversation_contexts(patient_id);
    CREATE INDEX IF NOT EXISTS idx_uncertainty_records_patient ON uncertainty_records(patient_id, resolution_status);
    CREATE INDEX IF NOT EXISTS idx_memory_conflicts_patient ON memory_conflicts(patient_id, status);
    CREATE INDEX IF NOT EXISTS idx_family_rel_patient ON family_relationships(patient_id);
    CREATE INDEX IF NOT EXISTS idx_family_rel_persons ON family_relationships(person_id_a, person_id_b);
    CREATE INDEX IF NOT EXISTS idx_family_meetings_patient ON family_meetings(patient_id, meeting_date);
    CREATE INDEX IF NOT EXISTS idx_family_meetings_status ON family_meetings(status);
    CREATE INDEX IF NOT EXISTS idx_meeting_parts_meeting ON family_meeting_participants(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_meeting_parts_person ON family_meeting_participants(person_id);
    CREATE INDEX IF NOT EXISTS idx_obj_loc_patient ON object_location_logs(patient_id, object_name);
    CREATE INDEX IF NOT EXISTS idx_obj_loc_latest ON object_location_logs(patient_id, is_latest);
  `);

  // Incremental column migrations for existing SQLite databases
  const columnsToAdd = [
    { table: 'memories', col: "objects_linked TEXT DEFAULT '[]'" },
    { table: 'memories', col: "locations_linked TEXT DEFAULT '[]'" },
    { table: 'memories', col: "media_url TEXT" },
    { table: 'memories', col: "media_type TEXT" },
    { table: 'memories', col: "ai_extracted_notes TEXT" },
    { table: 'people', col: "photo_url TEXT" },
    { table: 'people', col: "generation INTEGER DEFAULT 0" },
    { table: 'people', col: "is_family INTEGER DEFAULT 1" },
    { table: 'people', col: "birth_date TEXT" },
    { table: 'objects', col: "room TEXT" },
    { table: 'objects', col: "location_details TEXT" },
    { table: 'objects', col: "status TEXT DEFAULT 'present'" },
    { table: 'objects', col: "verification_status TEXT DEFAULT 'verified'" },
    { table: 'objects', col: "previous_location TEXT" },
    { table: 'objects', col: "last_source TEXT DEFAULT 'voice'" },
    { table: 'routines', col: "voice_announcement TEXT" },
    { table: 'routines', col: "spoken_language TEXT DEFAULT 'en'" },
    { table: 'routines', col: "is_voice_enabled INTEGER DEFAULT 1" },
    { table: 'routine_completions', col: "completion_type TEXT DEFAULT 'voice_prompted'" },
    { table: 'routine_completions', col: "autonomy_score INTEGER DEFAULT 1" }
  ];

  for (const item of columnsToAdd) {
    try {
      db.exec(`ALTER TABLE ${item.table} ADD COLUMN ${item.col}`);
    } catch (e) {
      // Column already exists, safe to ignore
    }
  }

  return db;
}

module.exports = {
  getDatabase,
  initDatabase
};
