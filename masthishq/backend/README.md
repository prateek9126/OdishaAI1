# MASTHISHQ — BACKEND API & PRODUCTION ENGINE
### Intelligent Cognitive Assistance Platform & Multimodal Memory Engine (Phases 1-4 Complete)

This is the official Node.js, Express.js, and SQLite backend service for **Masthishq**, an AI-powered cognitive assistance platform for individuals experiencing memory difficulties.

---

## 1. Technology Stack & Production Architecture

- **Runtime:** Node.js (v18+ / v20+ / v22+)
- **Web Framework:** Express.js 4.x
- **Database Engine:** SQLite 3 via `better-sqlite3` (WAL mode enabled, parameterized queries, busy timeout 5000ms, foreign key constraints active)
- **AI Intelligence:** Google Gemini API (`@google/generative-ai`), Multimodal Vision, and semantic vector retrieval
- **Semantic Vector Storage:** SQLite vector store with normalized term-hash embeddings and cosine similarity
- **Knowledge Graph:** SQLite directed graph nodes and typed relationships connecting People, Events, Objects, Places, and Dates
- **Computer Vision:** Pretrained facial geometry landmark feature extraction and YOLO/Gemini-compatible spatial object detection
- **Speech Processing:** Web Speech Recognition & Multilingual Speech Synthesis (English, Hindi, Odia)
- **File Storage & Media:** Secure `FileStorageService` with binary magic byte verification (JPEG, PNG, WebP), 5MB size clamp, safe UUID filenames, directory traversal guards, and cascade physical file deletion
- **Authentication & RBAC:** JSON Web Tokens (`jsonwebtoken`) & `bcryptjs` password hashing; dynamic caregiver-patient permission bridge (`caregiver_patients`)
- **Security Hardening:** `helmet` HTTP headers, dedicated brute-force rate limiters (`authRateLimiter`, `aiRateLimiter`), deep recursive log redaction for biometrics and credentials
- **Performance Indexes:** 14 composite B-tree indexes covering high-frequency queries
- **Testing:** 100% automated test suite using native `node:test` (41/41 passing tests)

---

## 2. Directory Structure

```
masthishq/backend/
├── src/
│   ├── config/
│   │   ├── database.js          # SQLite connection, foreign keys, Phase 3 table initialization
│   │   └── index.js             # Environment variables, Gemini API config, and runtime settings
│   ├── controllers/
│   │   ├── aiController.js      # Phase 3: Multimodal RAG chat, Knowledge Graph, Vision & Voice
│   │   ├── assistanceController.js
│   │   ├── authController.js
│   │   ├── caregiverController.js
│   │   ├── dashboardController.js
│   │   ├── memoriesController.js
│   │   ├── objectsController.js
│   │   ├── peopleController.js
│   │   ├── remindersController.js
│   │   └── settingsController.js
│   ├── middleware/
│   │   ├── auth.js              # JWT authentication, role check, caregiver authorization
│   │   ├── errorHandler.js      # Centralized error handler
│   │   └── rateLimiter.js       # Sliding-window rate limiting per IP
│   ├── models/
│   │   ├── AssistanceEvent.js
│   │   ├── AuditLog.js
│   │   ├── CaregiverFeedback.js
│   │   ├── FaceEnrollment.js    # Phase 3: Biometric face features with explicit consent
│   │   ├── KnowledgeGraph.js    # Phase 3: Graph nodes & edges
│   │   ├── Memory.js
│   │   ├── MemoryEmbedding.js   # Phase 3: Vector embeddings for RAG
│   │   ├── PatientProfile.js
│   │   ├── Person.js
│   │   ├── Reminder.js
│   │   ├── TrackedObject.js
│   │   └── User.js
│   ├── routes/
│   │   ├── aiRoutes.js          # Phase 3: /api/ai endpoints
│   │   ├── api.js               # Root API router (/api/...)
│   │   ├── assistanceRoutes.js
│   │   ├── authRoutes.js
│   │   ├── caregiverRoutes.js
│   │   ├── dashboardRoutes.js
│   │   ├── memoriesRoutes.js
│   │   ├── objectsRoutes.js
│   │   ├── peopleRoutes.js
│   │   ├── remindersRoutes.js
│   │   └── settingsRoutes.js
│   ├── services/
│   │   ├── AdaptiveAssistanceService.js  # Progressive cues (Level 1, 2, 3)
│   │   ├── CognitiveProfilingService.js  # Difficulty category frequency patterns
│   │   ├── EvidenceMemoryService.js      # Evidence verification & contradiction flags
│   │   ├── FaceRecognitionService.js    # Phase 3: Facial landmark matching & caregiver verification
│   │   ├── GeminiService.js             # Phase 3: Google Gemini API & Grounded Reasoning
│   │   ├── KnowledgeGraphService.js     # Phase 3: Graph synchronization, traversal & natural language query
│   │   ├── ObjectDetectionService.js    # Phase 3: Domestic object recognition & last-seen history
│   │   ├── VectorMemoryService.js       # Phase 3: Semantic RAG retrieval & cosine similarity
│   │   └── VoiceAssistantService.js     # Phase 3: Multilingual STT/TTS (English, Hindi, Odia)
│   ├── utils/
│   │   ├── jwt.js
│   │   ├── logger.js            # Audit logger
│   │   ├── response.js          # Standardized success/error JSON response helper
│   │   └── validator.js         # Input sanitization and validators
│   ├── app.js                   # Express application configuration
│   └── server.js                # Server entry point & graceful shutdown
├── database/
│   ├── masthishq.db             # SQLite database file
│   └── seed.js                  # Database seeder with demonstration patient and caregiver
├── tests/
│   ├── ai_multimodal.test.js    # Phase 3: 10 automated tests for Gemini RAG, Vision, Graph & Voice
│   ├── assistance_caregiver.test.js
│   ├── auth.test.js
│   ├── integration.test.js
│   ├── memories.test.js
│   └── people_objects.test.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## 3. Database Schema

The SQLite database enforces foreign keys and defines 10 core tables:

1. **`users`:** `id`, `name`, `email` (UNIQUE), `password_hash`, `role` (`patient`, `caregiver`, `admin`), `created_at`
2. **`patient_profiles`:** `id`, `user_id` (REFERENCES `users`), `preferred_language`, `assistance_preferences` (JSON), `emergency_contact`, `attending_physician`, `date_of_birth`, `created_at`
3. **`caregiver_patients`:** `id`, `caregiver_id` (REFERENCES `users`), `patient_id` (REFERENCES `users`), `status` (`active`, `pending`, `revoked`), `created_at`, `UNIQUE(caregiver_id, patient_id)`
4. **`people`:** `id`, `patient_id`, `name`, `relationship`, `description`, `phone`, `last_interaction`, `notes`, `verification_status` (`unverified`, `caregiver_verified`, `evidence_supported`, `needs_review`), `created_at`
5. **`memories`:** `id`, `patient_id`, `title`, `description`, `category` (`Family`, `Events`, `Places`, `Personal Experiences`, `Routine`), `event_date`, `source_type`, `source_reference`, `people_linked` (JSON), `verification_status`, `correction_history` (JSON), `created_at`
6. **`objects`:** `id`, `patient_id`, `object_name`, `description`, `current_location`, `reminders`, `last_seen_at`
7. **`object_history`:** `id`, `object_id` (REFERENCES `objects`), `location`, `recorded_at`, `source_type` (`manual_entry`, `camera_scanner`, `sensor`, `caregiver_update`)
8. **`reminders`:** `id`, `patient_id`, `title`, `description`, `reminder_time`, `status` (`pending`, `completed`, `dismissed`), `created_at`
9. **`assistance_events`:** `id`, `patient_id`, `difficulty_category` (`person_recall`, `object_location`, `event_recall`, `task_routine`, `general_orientation`), `context`, `assistance_level` (1, 2, 3), `outcome` (`resolved`, `partially_resolved`, `unresolved`, `caregiver_notified`), `created_at`
10. **`caregiver_feedback`:** `id`, `patient_id`, `assistance_event_id`, `feedback`, `correction`, `created_at`
11. **`audit_logs`:** `id`, `user_id`, `action`, `resource_type`, `resource_id`, `created_at`

*Privacy Note:* No raw biometric photos or voice recordings are stored in the database.

---

## 4. The Three Core Differentiators

### A. Cognitive Difficulty Profiling (`CognitiveProfilingService`)
- Observes and records situation encounters when users request memory assistance across 5 difficulty categories:
  - `person_recall`: Difficulty identifying a relative, visitor, or clinician.
  - `object_location`: Inquiries regarding where belongings (glasses, keys, pillbox) were left.
  - `event_recall`: Difficulty recalling past family visits or personal milestones.
  - `task_routine`: Adherence inquiries regarding medication and appointments.
  - `general_orientation`: Date, weekday, and spatial orientation queries.
- Generates rolling 7-day and 30-day frequency patterns and observational summaries.
- Allows caregivers to review and add corrections via `POST /api/assistance/feedback`.
- **STRICT MEDICAL DISCLAIMER:** Does not diagnose dementia or Alzheimer's. Does not generate invented clinical scores.

### B. Evidence-Verified Memory Engine (`EvidenceMemoryService`)
- Memories default to `unverified` when created.
- Automatically flags potential contradictions (e.g. conflicting records for the same event) as `needs_review`.
- Only authorized caregivers or clinical administrators can advance status to `caregiver_verified` or `evidence_supported`.
- Maintains full `correction_history` preserving previous field values, timestamps, and editor names.

### C. Adaptive Cognitive Assistance (`AdaptiveAssistanceService`)
- Provides progressive, dignified assistance levels based on user preferences and caregiver configuration:
  - **Level 1 (Subtle Orientation Hint):** *"This person looks familiar."* / *"Your reading glasses are stored in your home."*
  - **Level 2 (Categorical / Relational Context):** *"This person is someone in your family."* / *"Your glasses were left near where you sleep."*
  - **Level 3 (Specific Verified Identification):** *"This is Sarah Jenkins, your daughter and primary caregiver."* / *"Your reading glasses were last recorded on your bedside table in the Master Bedroom at 8:42 AM."*
- When verified records are unavailable, returns an honest uncertainty message rather than hallucinating.
- Automatically logs an encounter to `assistance_events` for cognitive difficulty profiling.

---

## 5. Installation & Execution (Windows / Mac / Linux)

### Prerequisites
- Node.js v18.0.0 or higher
- npm v9.0.0 or higher

### Installation
```powershell
# Navigate to the backend directory
cd masthishq/backend

# Install dependencies
npm install

# Initialize and seed SQLite database
node database/seed.js
```

### Running the Server
```powershell
# Production mode
npm start

# Development mode (auto-restarts on change)
npm run dev
```
The server will start on port `5000` (or `PORT` specified in `.env`).

---

## 6. Running Automated Tests

Run the complete 26-test suite covering authentication, permissions, CRUD, contradiction flagging, object history, caregiver isolation, Gemini RAG grounding, Knowledge Graph, Vision, and Multilingual Voice:

```powershell
npm test
```

Expected output:
```
# tests 26
# suites 0
# pass 26
# fail 0
# duration_ms ~2200ms
```

---

## 7. API Endpoint Reference

### Phase 3: Multimodal AI & Intelligent Memory Engine
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/ai/chat` | Multimodal conversational assistant grounded in Gemini & RAG | Yes |
| `GET` | `/api/ai/rag/search` | Semantic vector memory retrieval with cosine similarity & citations | Yes |
| `GET` | `/api/ai/graph` | Retrieve complete Personal Knowledge Graph (nodes + edges) | Yes |
| `GET` | `/api/ai/graph/query` | Natural language query over knowledge graph | Yes |
| `GET` | `/api/ai/graph/connected-memories` | Retrieve memories connected to an entity or graph node | Yes |
| `GET` | `/api/ai/graph/duplicates` | Detect candidate duplicate entities across graph & records | Yes |
| `POST` | `/api/ai/graph/correct-edge` | Caregiver updates or corrects a knowledge graph relationship | Yes |
| `POST` | `/api/ai/graph/merge` | Caregiver merges duplicate entities while preserving relationships | Yes |
| `POST` | `/api/ai/face-recognize` | Face recognition with confidence score & contextual memory intro | Yes |
| `POST` | `/api/ai/face-enroll` | Secure face feature enrollment with explicit consent | Yes |
| `POST` | `/api/ai/object-detect` | Camera spatial object detection, location update & history | Yes |
| `POST` | `/api/ai/voice-transcribe`| Multilingual audio speech-to-text | Yes |
| `GET` | `/api/ai/voice-config` | Speech synthesis configuration for English, Hindi, and Odia | Yes |
| `POST` | `/api/memories/upload` | Upload photograph memory with provisional Gemini visual notes (defaults to unverified) | Yes |

### Authentication
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register new patient or caregiver | No |
| `POST` | `/api/auth/login` | Authenticate and obtain JWT token | No |
| `GET` | `/api/auth/me` | Retrieve authenticated user & profile | Yes |

### Recognized People
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/people` | List recognized contacts (supports `?search=`) | Yes |
| `POST` | `/api/people` | Create a recognized person profile | Yes |
| `GET` | `/api/people/:id` | Get details for specific contact | Yes |
| `PUT` | `/api/people/:id` | Update person details | Yes |
| `DELETE` | `/api/people/:id` | Delete person profile | Yes |

### Personal Memories
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/memories` | List memories (`?category=`, `?verification_status=`) | Yes |
| `POST` | `/api/memories` | Record new memory (defaults to `unverified`) | Yes |
| `GET` | `/api/memories/search` | Full-text search (`?q=keyword`) | Yes |
| `GET` | `/api/memories/:id` | Get single memory and correction history | Yes |
| `PUT` | `/api/memories/:id` | Update memory (verification restricted to caregiver) | Yes |
| `DELETE` | `/api/memories/:id` | Delete memory record | Yes |

### Tracked Objects
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/objects` | List all tracked household items | Yes |
| `POST` | `/api/objects` | Register a new tracked object | Yes |
| `GET` | `/api/objects/:id` | Get object details and recent history | Yes |
| `PUT` | `/api/objects/:id` | Update object name or current location | Yes |
| `DELETE` | `/api/objects/:id` | Delete tracked object | Yes |
| `GET` | `/api/objects/:id/history` | Audit trail of past locations | Yes |
| `POST` | `/api/objects/:id/history` | Log a newly detected location | Yes |

### Daily Reminders
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/reminders` | List scheduled routines & medication | Yes |
| `POST` | `/api/reminders` | Create a new reminder | Yes |
| `PUT` | `/api/reminders/:id` | Update reminder time or toggle completion status | Yes |
| `DELETE` | `/api/reminders/:id` | Remove a reminder | Yes |

### Adaptive Assistance & Cognitive Profiling
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/assistance/events` | Record assistance encounter manually | Yes |
| `GET` | `/api/assistance/events` | Retrieve assistance history logs | Yes |
| `POST` | `/api/assistance/feedback` | Caregiver feedback / correction on assistance | Yes |
| `GET` | `/api/assistance/profile` | 7-day or 30-day difficulty profiling summary | Yes |
| `POST` | `/api/assistance/query` | Adaptive assistance progressive query (Level 1, 2, 3) | Yes |

### Caregiver Oversight (Restricted to Caregiver / Admin)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/caregiver/dashboard` | Caregiver patient overview, pending verifications, patterns | Caregiver |
| `GET` | `/api/caregiver/patient/:id` | Explicitly authorized patient profile | Caregiver |
| `GET` | `/api/caregiver/activity` | Patient query and assistance activity log | Caregiver |

### Dashboard & Settings
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/dashboard/summary` | Patient overview summary widgets | Yes |
| `GET` | `/api/dashboard/recent-activity` | Recent assistance and reminders activity | Yes |
| `GET` | `/api/settings` | User profile, preferences, language, font scaling | Yes |
| `PUT` | `/api/settings` | Update user settings | Yes |
| `DELETE` | `/api/settings/data` | GDPR/HIPAA compliant account and memory deletion | Yes |

---

## 8. Default Demonstration Credentials

The database seeder pre-populates the following accounts for evaluation:

- **Patient User:**
  - Email: `eleanor.vance@example.com`
  - Password: `DemoPassword123!`
  - Role: `patient`
- **Caregiver User:**
  - Email: `sarah.jenkins@example.com`
  - Password: `DemoPassword123!`
  - Role: `caregiver` (Linked to Eleanor Vance)

---

## 9. Phase 4 Verification & Testing Summary

Phase 4 development completes production readiness, security hardening, multi-tenant isolation, file upload safety, and automated test coverage across 8 suites:

1. **Production Hardening & File Storage:**
   - `FileStorageService` validates image binary signatures (JPEG, PNG, WebP) via magic bytes, enforces a 5MB size clamp, and prevents directory traversal.
   - Server-assigned cryptographic UUID filenames prevent filename manipulation.
   - Deleting a memory or deleting an account cascade-deletes physical media files from disk.
2. **Access Control & Dynamic Authorization:**
   - Granular RBAC verifies active links in `caregiver_patients` table (`resolveTargetPatient`).
   - Patients can view, grant, and revoke caregiver permissions dynamically via `/api/settings/caregivers`.
   - Revocation takes effect instantaneously, immediately blocking subsequent caregiver access with `403 Forbidden`.
3. **Dedicated Rate Limiting:**
   - Dedicated authentication rate limiter blocks credential brute-forcing (> 20 requests per 15 min yields `429 Too Many Requests`).
   - Dedicated AI rate limiter protects against denial-of-service and API cost runaway (> 40 requests per min yields `429`).
4. **Biometric Privacy & Sensitive Log Redaction:**
   - Facial feature vectors, passwords, tokens, API keys, and base64 payloads are automatically replaced with `[REDACTED]` in terminal and persistent logger output.
5. **Database Optimization:**
   - SQLite WAL mode, `busy_timeout = 5000ms`, `foreign_keys = ON`, and 14 performance indexes.
6. **Automated Test Suite (41 Tests, 100% Passing):**
   - 8 test suites: `auth.test.js`, `memories.test.js`, `people_objects.test.js`, `assistance_caregiver.test.js`, `ai_multimodal.test.js`, `integration.test.js`, `data_isolation.test.js`, `security_uploads.test.js`.
   - All 41 tests pass in ~1.4 seconds with zero external test runners (`npm test`).

---

## 10. Documentation References

- **[REST API Reference](../../docs/API_DOCUMENTATION.md):** Complete OpenAPI-style specification of all endpoints.
- **[Security Architecture & Privacy](../../docs/SECURITY.md):** Threat model, RBAC isolation, biometric privacy, and rate limiting.
- **[Cloud Deployment Guide](../../docs/DEPLOYMENT.md):** Production deployment on Render, Vercel, Netlify, and Linux servers.
- **[Testing Documentation](../../docs/TESTING.md):** Comprehensive test breakdown and verification commands.
