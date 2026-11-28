# MASTHISHQ REST API DOCUMENTATION
## Full Production API Specification (Phases 1-5 Complete)

The Masthishq backend exposes a secure RESTful API under the `/api` prefix. All requests and responses use standard JSON payloads (`Content-Type: application/json`).

---

### Global Conventions & Standards

#### 1. Base URL
- **Local Development:** `http://localhost:5000/api`
- **Production Deployment:** `https://your-masthishq-backend.onrender.com/api`

#### 2. Authentication Header
Protected endpoints require an `Authorization` header containing a valid JSON Web Token:
```http
Authorization: Bearer <jwt_token>
```

#### 3. Standard Response Format
All API endpoints return a uniform envelope structure:

##### Success Response (HTTP 200, 201)
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": { ... }
}
```

##### Error Response (HTTP 400, 401, 403, 404, 429, 500)
```json
{
  "success": false,
  "message": "Human-readable description of error condition",
  "errors": [ ... ]
}
```

---

## 1. Authentication & Session (`/api/auth`)

### 1.1 Register Account
Creates a new patient or caregiver account.

- **URL:** `POST /api/auth/register`
- **Auth Required:** No
- **Rate Limit:** 20 requests per 15 minutes (`authRateLimiter`)
- **Request Body:**
  ```json
  {
    "name": "Eleanor Vance",
    "email": "eleanor.vance@example.com",
    "password": "SecurePassword123!",
    "role": "patient",
    "preferred_language": "en",
    "emergency_contact": "Sarah Jenkins - +1 (555) 234-5678",
    "attending_physician": "Dr. Robert Hayes"
  }
  ```
- **Validation Rules:**
  - `name`: String, 2-100 characters, required.
  - `email`: Valid RFC 5322 email string, unique, required.
  - `password`: String, minimum 8 characters with at least one letter and one number, required.
  - `role`: Must be either `'patient'` or `'caregiver'`. Defaults to `'patient'`.
- **Response `201 Created`:**
  ```json
  {
    "success": true,
    "message": "Account registered successfully",
    "data": {
      "user": {
        "id": 1,
        "name": "Eleanor Vance",
        "email": "eleanor.vance@example.com",
        "role": "patient",
        "created_at": "2026-11-18T04:00:00.000Z"
      },
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
  }
  ```

### 1.2 Login
Authenticates an existing user and returns a signed JWT.

- **URL:** `POST /api/auth/login`
- **Auth Required:** No
- **Rate Limit:** 20 requests per 15 minutes (`authRateLimiter`)
- **Request Body:**
  ```json
  {
    "email": "eleanor.vance@example.com",
    "password": "SecurePassword123!"
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "user": {
        "id": 1,
        "name": "Eleanor Vance",
        "email": "eleanor.vance@example.com",
        "role": "patient"
      },
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
  }
  ```
- **Error Codes:** `400` (Missing fields), `401` (Invalid credentials), `429` (Rate limit exceeded).

### 1.3 Get Current User Session
Returns the authenticated profile of the bearer token.

- **URL:** `GET /api/auth/me`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": 1,
        "name": "Eleanor Vance",
        "email": "eleanor.vance@example.com",
        "role": "patient"
      },
      "profile": {
        "preferred_language": "en",
        "assistance_preferences": { "preferred_level": 3 },
        "emergency_contact": "Sarah Jenkins",
        "attending_physician": "Dr. Robert Hayes"
      }
    }
  }
  ```

---

## 2. Personal Memories (`/api/memories`)

Authoritative source of truth for autobiographical events and evidence-grounded recall.

### 2.1 List Memories
- **URL:** `GET /api/memories`
- **Auth Required:** Yes (Patient retrieves own; authorized Caregiver retrieves linked patient records via `X-Patient-Id`)
- **Query Parameters:**
  - `category` (optional): Filter by category (`Family`, `Events`, `Places`, `Personal Experiences`, `Routine`).
  - `verification_status` (optional): `unverified`, `caregiver_verified`, `evidence_supported`, `needs_review`.
  - `search` (optional): Case-insensitive text search in title and description.
- **Response `200 OK`:** Array of memory records.

### 2.2 Create Memory Record
- **URL:** `POST /api/memories`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "title": "Wedding Anniversary in Carmel",
    "description": "Celebrated 45th anniversary at Carmel-by-the-Sea with Arthur.",
    "category": "Events",
    "event_date": "1995-09-18",
    "source_type": "patient_report",
    "source_reference": "Spoken recollection",
    "people_linked": ["Arthur Vance"]
  }
  ```
- **Response `201 Created`:** Created memory record with assigned ID.

### 2.3 Upload Photographic Media Memory
Uploads and validates a photographic memory with binary inspection and anti-traversal storage.

- **URL:** `POST /api/memories/upload`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "title": "Summer Garden Tea Party",
    "description": "Tea on the back garden patio with blooming roses.",
    "category": "Personal Experiences",
    "event_date": "2026-07-14",
    "image_data": "data:image/jpeg;base64,...",
    "people_linked": ["Maya Patel"]
  }
  ```
- **Security Validation:**
  - Validates Base64 header and image MIME (`image/jpeg`, `image/png`, `image/webp`).
  - Verifies magic byte binary signatures (rejects disguised scripts or executables with `400`).
  - Enforces 5MB maximum file size.
  - Automatically isolates in `uploads/` directory with `patient_<id>_<uuid>.<ext>` safe filename.
  - Strictly defaults `verification_status` to `'unverified'`.
- **Response `201 Created`:** Memory record with `media_url` and provisional extracted notes.

### 2.4 Get Memory Details
- **URL:** `GET /api/memories/:id`
- **Auth Required:** Yes (Strict data isolation: returns `404` if requested memory belongs to another patient).

### 2.5 Update Memory Record
- **URL:** `PUT /api/memories/:id`
- **Auth Required:** Yes
- **RBAC Rules:** Only caregivers or clinicians can elevate `verification_status` to `'caregiver_verified'` or `'evidence_supported'`. Attempts by patient accounts are rejected with `400`.
- **Response `200 OK`:** Updated memory object with appended audit history in `correction_history`.

### 2.6 Delete Memory Record (Cascade Deletion)
- **URL:** `DELETE /api/memories/:id`
- **Auth Required:** Yes
- **Cascade Behavior:**
  1. Unlinks associated physical file from disk in `uploads/`.
  2. Deletes associated semantic vector embeddings from `memory_embeddings`.
  3. Deletes associated Personal Knowledge Graph nodes and edges.
  4. Removes database record.
- **Response `200 OK`:** `{ "success": true, "message": "Memory record deleted" }`.

---

## 3. Recognized People (`/api/people`)

Biometric face enrollment and relationship directory.

### 3.1 List Recognized People
- **URL:** `GET /api/people`
- **Auth Required:** Yes
- **Response `200 OK`:** List of contact profiles with relationship and verification tags.

### 3.2 Create Recognized Person Profile
- **URL:** `POST /api/people`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "name": "Sarah Jenkins",
    "relationship": "Daughter and Primary Caregiver",
    "description": "Lives nearby in Seattle. Visits every Tuesday and Thursday.",
    "phone": "+1 (555) 234-5678",
    "verification_status": "caregiver_verified"
  }
  ```
- **Response `201 Created`:** Created profile.

### 3.3 Enroll Face Vector for Facial Recognition
- **URL:** `POST /api/people/:id/enroll-face`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "feature_vector": [0.12, -0.45, 0.88, ...],
    "source_type": "camera_live"
  }
  ```
- **Biometric Security:** Normalizes feature vector to unit sphere. Feature vectors are redacted from production logger outputs to protect biometric privacy.
- **Response `200 OK`:** Enrollment confirmation.

### 3.4 Get Person Details & Linked Memories
- **URL:** `GET /api/people/:id`
- **Auth Required:** Yes
- **Response `200 OK`:** Person profile including connected memories retrieved from relational SQLite and Knowledge Graph.

---

## 4. Tracked Objects & Belongings (`/api/objects`)

Maintains current physical locations and chronological sightings of personal domestic belongings.

### 4.1 List Tracked Objects
- **URL:** `GET /api/objects`
- **Auth Required:** Yes
- **Response `200 OK`:** Array of objects with `current_location`, `last_seen_at`, and `recent_history`.

### 4.2 Create Tracked Object
- **URL:** `POST /api/objects`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "object_name": "Reading Glasses",
    "description": "Tortoise shell frame prescription reading glasses",
    "current_location": "Living Room Oak Coffee Table"
  }
  ```
- **Response `201 Created`:** Created object with initial history entry.

### 4.3 Update Object Location (Computer Vision / Manual)
- **URL:** `PUT /api/objects/:id/location`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "location": "Bedside Nightstand",
    "source_type": "cv_camera_scan"
  }
  ```
- **Response `200 OK`:** Updates `current_location`, stamps `last_seen_at = CURRENT_TIMESTAMP`, and appends an immutable entry to `object_history`.

---

## 5. Daily Care Reminders (`/api/reminders`)

Routines, medications, and clinical appointments.

### 5.1 List Reminders
- **URL:** `GET /api/reminders`
- **Auth Required:** Yes
- **Query Parameters:** `status` (`pending`, `completed`, `all`).
- **Response `200 OK`:** Array of scheduled reminders.

### 5.2 Create Reminder
- **URL:** `POST /api/reminders`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "title": "Evening Donepezil 10mg",
    "description": "Take 1 tablet with full glass of water after dinner",
    "reminder_time": "2026-11-18T20:00:00Z"
  }
  ```
- **Response `201 Created`:** Created reminder.

### 5.3 Toggle Reminder Completion
- **URL:** `PATCH /api/reminders/:id/toggle`
- **Auth Required:** Yes
- **Response `200 OK`:** Returns reminder with updated `status` (`completed` or `pending`).

---

## 6. Multimodal AI & Intelligent Memory Engine (`/api/ai`)

Contextual reasoning, multimodal retrieval, semantic vector search, and voice interactions.

### 6.1 Conversational AI Query
- **URL:** `POST /api/ai/chat`
- **Auth Required:** Yes
- **Rate Limit:** 40 requests per minute (`aiRateLimiter`)
- **Request Body:**
  ```json
  {
    "message": "Who is visiting me today and where are my keys?",
    "preferred_level": 3
  }
  ```
- **Grounding Guarantee:**
  - AI prompt enforces strict grounding in patient's SQLite memories and verified records.
  - If a fact is unverified or unknown, the engine responds honestly and never hallucinates names or dates.
  - Detects contradictions and alerts the patient with a gentle caregiver review disclaimer.
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "response": "Your daughter Sarah Jenkins is visiting today at 2:00 PM. According to your records, your keyring was last seen on the hallway entry table.",
      "sources": [
        { "id": 1, "title": "Sarah Jenkins Weekly Visits", "verification_status": "caregiver_verified" },
        { "id": 3, "title": "Front Door Keyring", "verification_status": "evidence_supported" }
      ],
      "conflict": false
    }
  }
  ```

### 6.2 Semantic Vector Search (RAG)
- **URL:** `POST /api/ai/search`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "query": "Where did I go on vacation with Arthur?",
    "limit": 5
  }
  ```
- **Response `200 OK`:** Top ranked semantic memories scored by cosine similarity.

### 6.3 Multilingual Voice Assistant
- **URL:** `POST /api/ai/voice`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "transcript": "আমার চশমা কোথায়?",
    "language": "bn"
  }
  ```
- **Supported Languages:** English (`en`), Hindi (`hi`), Odia (`or`), Bengali (`bn`), Spanish (`es`).
- **Response `200 OK`:** Synthesized answer and text-to-speech cues in preferred language.

### 6.4 Computer Vision Face Recognition
- **URL:** `POST /api/ai/vision/recognize-face`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "face_embedding": [0.11, -0.44, 0.89, ...],
    "context": "Front door doorbell camera"
  }
  ```
- **Safety Rule:** Strict Euclidean distance threshold. If distance > 0.40, returns `identified: false` ("Unknown visitor"). Never forces a false match to an enrolled family member.
- **Response `200 OK`:** Recognized person profile or honest unknown visitor status.

### 6.5 Personal Knowledge Graph Inspection
- **URL:** `GET /api/ai/graph`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "nodes": [
      { "id": 1, "label": "Eleanor Vance", "node_type": "Person" },
      { "id": 2, "label": "Lakehouse Vacation", "node_type": "Event" }
    ],
    "edges": [
      { "id": 10, "source": 1, "target": 2, "relationship": "ATTENDED" }
    ]
  }
  ```

---

## 7. Caregiver Oversight & Clinical Feedback (`/api/caregiver`)

Dedicated endpoints for family members, designated caregivers, and clinicians.

### 7.1 Caregiver Dashboard Overview
- **URL:** `GET /api/caregiver/dashboard`
- **Auth Required:** Yes (Role must be `caregiver` or `admin`)
- **Headers:** Optional `X-Patient-Id: <id>` (defaults to primary linked patient).
- **Access Rule:** Requires an active record in `caregiver_patients`. Returns `403 Forbidden` if unauthorized.
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "patient": { "id": 1, "name": "Eleanor Vance", "email": "eleanor@example.com" },
      "pending_verifications": [ ... ],
      "pending_count": 2,
      "assistance_patterns": [
        { "category": "object_location", "count": 6, "percentage": 42.8 }
      ],
      "total_inquiries_7d": 14,
      "clinical_disclaimer": "Observational query pattern logs for caregiver oversight. No clinical diagnosis."
    }
  }
  ```

### 7.2 Patient Profile Details
- **URL:** `GET /api/caregiver/patient/:id`
- **Auth Required:** Yes (Caregiver role; verified authorization for requested patient ID).
- **Response `200 OK`:** Patient demographic information, emergency contact, and physician.

---

## 8. Adaptive Cognitive Assistance & Profiling (`/api/assistance`)

Dynamic cognitive difficulty profiling and 3-Tier progressive scaffolding with multilingual support.

### 8.1 Progressive 3-Tier Query Processing
- **URL:** `POST /api/assistance/query`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "query": "Who is Rahul?",
    "requested_level": 2
  }
  ```
- **Language Detection:** Automatically identifies English, Hindi (Devanagari), and Odia script to generate localized hints across Tier 1 (Subtle), Tier 2 (Relational Anchor), and Tier 3 (Explicit).
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "query": "Who is Rahul?",
      "assistance_level": 2,
      "difficulty_category": "person_recall",
      "confidence": "verified",
      "response": "Your grandson Rahul, who brought you cardamom tea and shared watercolor painting.",
      "entity": { "type": "person", "record": { "id": 1, "name": "Rahul", "relationship": "Grandson" } },
      "disclaimer": "Masthishq provides cognitive orientation cues from verified records. It is not medical treatment."
    }
  }
  ```

### 8.2 Get Cognitive Difficulty Profile
- **URL:** `GET /api/assistance/profile`
- **Auth Required:** Yes
- **Response `200 OK`:** Aggregated difficulty score (0.0 to 1.0), category distribution, and recommendation for current preferred cognitive tier.

### 8.3 Record Assistance Encounter
- **URL:** `POST /api/assistance/events`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "difficulty_category": "object_location",
    "context": "Searching for reading glasses",
    "assistance_level": 2,
    "outcome": "resolved"
  }
  ```
- **Response `201 Created`:** Recorded event.

---

## 9. Patient Settings & Caregiver Permissions (`/api/settings`)

Granular privacy management, caregiver access grants, and complete data deletion.

### 8.1 Get Settings
- **URL:** `GET /api/settings`
- **Auth Required:** Yes
- **Response `200 OK`:** Current user account details and assistance preferences.

### 8.2 Update Settings
- **URL:** `PUT /api/settings`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "name": "Eleanor Vance",
    "emergency_contact": "Sarah Jenkins - +1 (555) 234-5678",
    "attending_physician": "Dr. Robert Hayes",
    "preferred_language": "en",
    "assistance_preferences": {
      "preferred_level": 3,
      "voice_speed": "normal",
      "font_size": "large",
      "high_contrast": false
    }
  }
  ```
- **Response `200 OK`:** Synchronized configuration.

### 8.3 List Authorized Caregivers
- **URL:** `GET /api/settings/caregivers`
- **Auth Required:** Yes (Patient role)
- **Response `200 OK`:** List of caregivers who currently hold access to the patient's records.

### 8.4 Authorize Caregiver by Email
- **URL:** `POST /api/settings/caregivers`
- **Auth Required:** Yes (Patient role)
- **Request Body:**
  ```json
  {
    "caregiver_email": "sarah.jenkins@example.com"
  }
  ```
- **Response `201 Created`:** Caregiver access granted.

### 8.5 Revoke Caregiver Access
- **URL:** `DELETE /api/settings/caregivers/:caregiverId`
- **Auth Required:** Yes (Patient role)
- **Effect:** Immediately terminates caregiver's ability to view patient records, overview, or logs (subsequent caregiver requests return `403 Forbidden`).
- **Response `200 OK`:** Authorization revoked.

### 8.6 Permanent Data Deletion (GDPR / Health Privacy Compliance)
- **URL:** `DELETE /api/settings/data`
- **Auth Required:** Yes
- **Effect:**
  - Cascades complete erasure across all 14 database tables for the authenticated user.
  - Physically deletes all stored images and files from disk in `uploads/`.
  - Removes user account and revokes active JWT sessions.
- **Response `200 OK`:** Confirmation of permanent erasure.

---

## 9. System Diagnostics & Health (`/api/health`)

- **URL:** `GET /api/health`
- **Auth Required:** No
- **Response `200 OK`:**
  ```json
  {
    "status": "ok",
    "version": "6.0.0",
    "service": "Masthishq Backend API (Phase 6 - Proactive Memory Assistance & Life Support)",
    "timestamp": "2026-11-18T07:00:00.000Z",
    "features": [
      "Gemini Multimodal AI",
      "Semantic RAG",
      "Knowledge Graph",
      "Face Recognition",
      "Object Tracking",
      "Proactive Memory Assistance",
      "Personalized Daily Routines",
      "Smart Memory Reminders",
      "Family Network",
      "Multimodal Memory Journal",
      "Caregiver Collaboration"
    ]
  }
  ```

---

## 10. Proactive Daily Assistance (`/api/daily-assistance`)

### 10.1 Daily Overview & Proactive Orientation
- **URL:** `GET /api/daily-assistance/overview`
- **Auth Required:** Yes
- **Query Params:** `date` (optional, `YYYY-MM-DD`)
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "date": "2026-11-18",
      "day_of_week": "tue",
      "proactive_message": "Grandson Rahul Vance is visiting today at 2:00 PM for afternoon tea on the porch swing.",
      "orientation": {
        "date": "2026-11-18",
        "day_of_week": "tue",
        "time_of_day": "morning",
        "time": "09:30 AM"
      },
      "today_routines": [
        {
          "id": 1,
          "title": "Morning Blood Pressure Medication",
          "category": "medication",
          "scheduled_time": "08:30",
          "is_completed": true,
          "completed": true
        }
      ],
      "smart_reminders": [
        {
          "id": 1,
          "title": "Grandson Rahul Family Visit",
          "category": "event_based",
          "scheduled_time": "14:00",
          "status": "pending"
        }
      ],
      "unread_notifications_count": 2
    }
  }
  ```

### 10.2 Context-Aware Query Continuity
- **URL:** `POST /api/daily-assistance/query`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "query": "What should I remember about today?",
    "previous_context": null
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "query": "What should I remember about today?",
      "response": "You have a scheduled family visit today: Grandson Rahul Family Visit. Rahul is visiting this afternoon. You also have Morning Blood Pressure Medication scheduled for 08:30.",
      "grounded": true,
      "model": "Masthishq Proactive Context Engine",
      "schedule_context": { ... }
    }
  }
  ```

---

## 11. Personalized Daily Routine Engine (`/api/routines`)

### 11.1 List Routines with Today Completion Status
- **URL:** `GET /api/routines`
- **Auth Required:** Yes
- **Query Params:** `date` (optional), `is_paused` (`true`/`false`)
- **Response `200 OK`:** Array of patient routines with date-specific completion state.

### 11.2 Create Daily Routine
- **URL:** `POST /api/routines`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "title": "Morning Porch Walk & Fresh Air",
    "category": "morning",
    "routine_time": "09:00",
    "description": "15-minute gentle stroll in the garden."
  }
  ```
- **Response `201 Created`:** Routine object.

### 11.3 Toggle Routine Completion for Today
- **URL:** `POST /api/routines/:id/toggle-today`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "routine_id": 1,
      "completed_date": "2026-11-18",
      "completed": true
    }
  }
  ```

### 11.4 Update / Pause Routine
- **URL:** `PUT /api/routines/:id`
- **Auth Required:** Yes
- **Request Body:** `{ "is_active": 0 }` (or `{ "is_paused": 1 }`)
- **Response `200 OK`:** Updated routine.

### 11.5 Delete Routine
- **URL:** `DELETE /api/routines/:id`
- **Auth Required:** Yes
- **Response `200 OK`:** Deletion confirmation.

---

## 12. Smart Memory Reminders (`/api/smart-reminders`)

- **`GET /api/smart-reminders`**: List patient smart reminders.
- **`POST /api/smart-reminders`**: Create new reminder linked to memories or scheduled visits.
- **`POST /api/smart-reminders/:id/dismiss`**: Dismiss reminder state.
- **`DELETE /api/smart-reminders/:id`**: Remove reminder.

---

## 13. Personalization & Cognitive Learning (`/api/personalization`)

### 13.1 Assistance Interaction Patterns
- **URL:** `GET /api/personalization/assistance-patterns`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "total_interactions": 18,
      "category_breakdown": [
        { "category": "person_recall", "count": 8, "percentage": 44 },
        { "category": "object_location", "count": 6, "percentage": 33 }
      ],
      "recommended_scaffolding": {
        "level": 2,
        "name": "Level 2: Relational Anchor",
        "description": "Provides associative memory anchors."
      },
      "clinical_disclaimer": "Non-clinical observational patterns derived strictly from system interactions..."
    }
  }
  ```

### 13.2 Update Personalization Profile Preferences
- **URL:** `PUT /api/personalization/profile`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "preferred_language": "en",
    "assistance_preferences": {
      "preferred_level": 2,
      "voice_speed": "normal"
    }
  }
  ```

---

## 14. Family & Relationship Memory Network (`/api/family-network`)

- **`GET /api/family-network`**: Returns family and caregiver directory enriched with linked autobiographical memories and relation tags.
- **`GET /api/family-network/:personId/memories`**: Returns complete contextual memory dossier for a specific person.

---

## 15. Multimodal Memory Journal (`/api/memory-journal`)

- **`GET /api/memory-journal`**: Query journal with filters:
  - `person`: Filter by connected person name.
  - `has_media`: Filter to memories containing photographic attachments.
  - `category`: Filter by autobiographical category.
  - `search`: Full text keyword search.
- **`POST /api/memory-journal`**: Add new multimodal journal entry with photo or voice note provenance.

---

## 16. In-App Notifications & Deduplication (`/api/notifications`)

- **`GET /api/notifications`**: Get active in-app notifications.
- **`POST /api/notifications/:id/read`**: Mark notification as read.
- **`POST /api/notifications/read-all`**: Mark all notifications as read.
- **`POST /api/notifications/:id/dismiss`**: Dismiss notification.

---

## 17. Predictive Cognitive Intelligence (`/api/predictive`)

Proactively generates timely cognitive prompts derived strictly from scheduled events, approaching routines, and recurring object searches. Strictly non-clinical and non-diagnostic.

### 17.1 Get Predictive Assistance Suggestions
- **URL:** `GET /api/predictive/assistance?limit=5`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "enabled": true,
      "suggestions": [
        {
          "id": 1,
          "suggestion_type": "upcoming_visit",
          "title": "Upcoming Family Visit: Sarah Jenkins",
          "message": "Sarah Jenkins is visiting this afternoon. Would you like to review memories of her last visit?",
          "suggested_memory_id": 1,
          "context_data": { "visitor_name": "Sarah Jenkins", "relationship": "Daughter" }
        }
      ],
      "disclaimer": "Predictive assistance generates timely cognitive suggestions derived strictly from scheduled events and past queries. Masthishq does not diagnose cognitive decline or health conditions."
    }
  }
  ```

### 17.2 Get & Update Predictive Preferences
- **URL:** `GET /api/predictive/preferences` and `PUT /api/predictive/preferences`
- **Auth Required:** Yes
- **Request Body (PUT):**
  ```json
  {
    "enabled": true,
    "suggest_family_visits": true,
    "suggest_appointments": true,
    "suggest_frequent_objects": true,
    "lead_time_minutes": 60
  }
  ```

### 17.3 Dismiss or Accept Suggestion
- **URL:** `POST /api/predictive/:id/dismiss` or `POST /api/predictive/:id/accept`
- **Auth Required:** Yes
- **Response `200 OK`:** `{ "id": 1, "dismissed": true }`

---

## 18. Environmental Scene Analysis & Context Awareness (`/api/environment`)

Explicitly activated camera analysis that describes domestic room scenes and identifies patient belongings with 3-way location contrast. No continuous background surveillance.

### 18.1 Analyze Environmental Scene
- **URL:** `POST /api/environment/analyze`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "roomHint": "Living Room Side Table",
    "imageBase64": "data:image/jpeg;base64,..."
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "scan_id": 12,
      "scene_description": "A wooden table surface with a desk lamp, reading glasses, and a notebook.",
      "room_hint": "Living Room Side Table",
      "detected_objects": [
        { "label": "Reading Glasses", "confidence": 0.94 }
      ],
      "matched_belongings": [
        {
          "object_id": 1,
          "object_name": "Reading Glasses",
          "current_visual_detection": { "detected": true, "confidence": 0.94, "room": "Living Room Side Table" },
          "historical_last_location": { "location": "Master Bedroom Nightstand", "last_seen_at": "2026-11-18 08:30:00" },
          "most_frequent_location": { "location": "Living Room Side Table", "observation_count": 5, "percentage": 71 }
        }
      ],
      "disclaimer": "Environmental context awareness is explicitly activated by user command. Masthishq strictly does not perform continuous surveillance and does not infer medical or emotional conditions."
    }
  }
  ```

### 18.2 Get Environmental Scan History
- **URL:** `GET /api/environment/history?limit=20`
- **Auth Required:** Yes

---

## 19. Personal Memory Graph & Deep Connections (`/api/memory-connections`)

Traverses autobiographical memories, connected people, objects, photographs, and adjacent timeline events.

### 19.1 Get Memory Graph Node Connections
- **URL:** `GET /api/memory-connections/:id`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "memory": { "id": 1, "title": "Family Sunday Dinner at Lakehouse", "event_date": "2026-11-15", "verification_status": "caregiver_verified" },
      "connected_people": [
        { "id": 1, "name": "Sarah Jenkins", "relationship": "Daughter & Primary Caregiver" },
        { "id": 2, "name": "Leo Jenkins", "relationship": "Grandson (Age 9)" }
      ],
      "connected_objects": [],
      "adjacent_events": [
        { "id": 3, "title": "Morning Prescription Regimen", "date": "2026-11-10" }
      ],
      "chronological_narrative": "On 2026-11-15, Family Sunday Dinner at Lakehouse took place...",
      "grounded_in_sqlite": true
    }
  }
  ```

### 19.2 Search Connected Memory Clusters
- **URL:** `GET /api/memory-connections/search?q=Sarah`
- **Auth Required:** Yes

---

## 20. Intelligent Multiscale Timeline (`/api/intelligent-timeline`)

Provides multiscale views (`day`, `week`, `month`, `milestones`, `all`) with explicit labeling of uncertain memories (`Connection pending caregiver review`).

### 20.1 Get Intelligent Timeline
- **URL:** `GET /api/intelligent-timeline?view=milestones&search=Lakehouse`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "view": "milestones",
      "stats": { "total_events": 8, "milestones_count": 8, "uncertain_count": 1 },
      "events": [
        {
          "id": "memory_1",
          "title": "Family Sunday Dinner at Lakehouse",
          "date": "2026-11-15",
          "category": "Family",
          "is_uncertain": false,
          "is_milestone": true
        }
      ],
      "disclaimer": "Uncertain or pending memories are explicitly labeled to preserve autobiographical truth without algorithmic hallucination."
    }
  }
  ```

### 20.2 Get Event Detail Node
- **URL:** `GET /api/intelligent-timeline/:eventId`
- **Auth Required:** Yes

---

## 21. Recurring Object Habituated Locations & 3-Way Distinction (`/api/object-context`)

Strictly prevents confusion between current visual sightings, last recorded database locations, and habitual locations.

### 21.1 Get Object Context (3-Way Distinction)
- **URL:** `GET /api/object-context/:id`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "object_id": 1,
      "object_name": "Reading Glasses",
      "most_frequent_location": { "location": "Living Room Side Table", "observation_count": 5, "percentage": 71 },
      "last_recorded_location": { "location": "Master Bedroom Nightstand", "last_seen_at": "2026-11-18 08:30:00" },
      "current_camera_detection": { "detected": false, "status": "Not detected in live view" },
      "distinction_narrative": "Current visual detection shows this item is not in live view. Historical database records show it was last recorded at Master Bedroom Nightstand. Most frequently, it is kept at Living Room Side Table (5 sightings).",
      "disclaimer": "Masthishq strictly distinguishes most frequent historical location, last recorded database location, and current visual camera detection."
    }
  }
  ```

### 21.2 Get All Frequent Locations
- **URL:** `GET /api/object-context/frequent-locations`
- **Auth Required:** Yes

### 21.3 Caregiver Location Correction
- **URL:** `POST /api/object-context/:id/correct`
- **Auth Required:** Yes (Caregiver role)
- **Request Body:**
  ```json
  {
    "newLocation": "Master Bedroom Nightstand",
    "notes": "Verified by caregiver Sarah."
  }
  ```

---

## 22. Multi-Turn Conversation Memory & Coreference (`/api/conversation`)

Tracks active conversation entities across conversational turns, resolving pronouns (*he*, *she*, *him*, *her*), object references (*it*, *them*), and temporal anchors (*that day*, *then*).

### 22.1 Get Active Conversation Context
- **URL:** `GET /api/conversation/context`
- **Auth Required:** Yes

### 22.2 Reset Conversation Context
- **URL:** `DELETE /api/conversation/context`
- **Auth Required:** Yes

---

## 23. Uncertainty Management & Caregiver Review Queue (`/api/uncertainty`)

Catches ambiguous queries (e.g. multiple people named "Rahul"), conflicting dates, and memory gaps. Asks clarification questions rather than hallucinating, and logs items to caregiver review queue.

### 23.1 Get Caregiver Uncertainty Review Queue
- **URL:** `GET /api/uncertainty/review`
- **Auth Required:** Yes (Caregiver role)
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "total_pending": 1,
      "records": [
        {
          "id": 4,
          "uncertainty_type": "ambiguous_entity",
          "query_or_context": "Tell me about Rahul",
          "details": "Query matched 2 distinct people in registry: Rahul Vance, Rahul Sharma",
          "clarification_prompt": "I found more than one person matching that name in your records...",
          "resolution_status": "pending"
        }
      ]
    }
  }
  ```

### 23.2 Resolve Uncertainty Record
- **URL:** `POST /api/uncertainty/:id/resolve`
- **Auth Required:** Yes (Caregiver role)
- **Request Body:**
  ```json
  {
    "status": "resolved_by_caregiver",
    "notes": "Eleanor was inquiring about grandson Rahul Vance. Verified by Sarah."
  }
  ```

---

## 24. Caregiver Factual Operational Insights (`/api/caregiver/insights`)

Compiles objective metrics for caregiver oversight without speculative diagnostic scores.

- **URL:** `GET /api/caregiver/insights`
- **Auth Required:** Yes (Caregiver role)
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "frequent_assistance_categories": [
        { "category": "object_location", "count": 6, "percentage": 42 },
        { "category": "person_recall", "count": 5, "percentage": 35 }
      ],
      "upcoming_activities": { "routines": [...], "reminders": [...] },
      "unverified_memories": [...],
      "pending_uncertainties": [...],
      "frequently_searched_objects": [...],
      "disclaimer": "Caregiver insights present observational, factual logs of system queries and scheduled routines. No clinical diagnostic risk scores or speculative cognitive decline predictions are produced."
    }
  }
  ```

---

## 25. Unified Natural-Language Memory Search (`/api/memory-search`)

Single natural-language search endpoint traversing text, people, objects, events, dates, and media attachments.

- **URL:** `POST /api/memory-search/query` or `GET /api/memory-search/query?q=...`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "query": "Where did I last keep my reading glasses?",
    "options": { "verifiedOnly": false }
  }
  ```
- **Response `200 OK`:** Returns structured search results across belongings, people, and memories.

---

## 26. Advanced Personal Memory Reasoning (`/api/ai/chat`)

Deep relationship reasoning across family members, chronological visits, associated activities, and photographs.

- **URL:** `POST /api/ai/chat`
- **Auth Required:** Yes (Patient or Linked Caregiver)
- **Request Body:**
  ```json
  {
    "query": "What did I do with Rahul during his last visit?",
    "language": "en",
    "responseStyle": "contextual"
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "query": "What did I do with Rahul during his last visit?",
      "response": "Your recorded memories mention a family gathering where you had afternoon tea on the veranda and looked through photo albums. There is also a photograph associated with that event.",
      "grounded": true,
      "conflict": false,
      "person": { "id": 138, "name": "Rahul", "relationship": "Grandson" },
      "has_photograph": true,
      "photograph_url": "/uploads/family_gathering_rahul_nov12.jpg",
      "model": "personal_memory_reasoning_engine"
    }
  }
  ```

---

## 27. Unified Multimodal Retrieval (`/api/ai/multimodal-query`)

Unified pipeline for processing uploaded family photographs, voice questions, and object images without guessing personal relationships from appearance alone.

- **URL:** `POST /api/ai/multimodal-query`
- **Auth Required:** Yes
- **Request Body:**
  ```json
  {
    "queryText": "Tell me about this day.",
    "imageBase64": "data:image/jpeg;base64,...",
    "modality": "photograph",
    "language": "en"
  }
  ```
- **Response `200 OK`:** Returns recognized enrolled individuals, matched photograph memories, and grounded evidence.

---

## 28. Intelligent Memory Discovery Hub (`/api/memories/discovery`)

Explores autobiographical memories organized by family members, months, celebrations, milestones, and photo collections. Strictly grounded in verified records.

- **URL:** `GET /api/memories/discovery`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "total_memories_discovered": 243,
      "by_family_member": [...],
      "by_month": [...],
      "celebrations": [...],
      "photo_collections": [...],
      "milestones": [...],
      "disclaimer": "All memory discovery suggestions are generated solely from your stored, verified records."
    }
  }
  ```

---

## 29. Memory Conflict & Duplicate Resolution (`/api/memories/conflicts`, `/api/memories/duplicates`)

Evidence verification engine for detecting duplicate records, conflicting event dates, and managing caregiver resolution audit trails.

- **URL:** `GET /api/memories/conflicts`
- **URL:** `GET /api/memories/duplicates`
- **URL:** `GET /api/memories/:id/audit-history`
- **URL:** `POST /api/memories/conflicts/:id/resolve` (Caregiver role required)
- **Resolve Request Body:**
  ```json
  {
    "action": "verify_primary",
    "notes": "Confirmed authoritative date via calendar"
  }
  ```

---

## 30. AI Operational Telemetry & Reliability Metrics (`/api/ai/metrics`)

Non-sensitive operational metrics tracking total requests, latency, timeout recovery, and safe cache hits.

- **URL:** `GET /api/ai/metrics`
- **Auth Required:** Yes
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": {
      "model": "gemini-1.5-flash",
      "total_requests": 14,
      "successful_requests": 14,
      "timed_out_requests": 0,
      "cache_hits": 6,
      "local_fallbacks": 14,
      "avg_latency_ms": 12,
      "privacy_note": "Telemetry tracks request counts and performance latencies only. No patient memory texts or identities are logged."
    }
  }
  ```


