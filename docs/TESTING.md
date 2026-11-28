# MASTHISHQ AUTOMATED TESTING SUITE & VERIFICATION GUIDE

Masthishq includes an end-to-end automated testing suite built on Node's native `node:test` runner. The test suite exercises every database query, security boundary, multimodal AI integration, and file storage operation with zero mock compromises.

---

## 1. Running the Test Suite

### Execute Full Test Suite (41 Tests)
```bash
cd backend
npm test
```

### Run an Individual Test Suite
```bash
node --test tests/data_isolation.test.js
node --test tests/security_uploads.test.js
node --test tests/ai_multimodal.test.js
```

---

## 2. Test Suite Architecture

```
backend/tests/
├── auth.test.js                 # Authentication, JWT signing, password hashing
├── memories.test.js             # Autobiographical memory CRUD & category filtering
├── people_objects.test.js       # Contact profiles, tracked items, location history
├── assistance_caregiver.test.js # Adaptive 3-tier assistance & caregiver oversight
├── ai_multimodal.test.js        # Gemini AI, Vector RAG, Knowledge Graph & Computer Vision
├── integration.test.js          # Full multi-step patient and caregiver user journey
├── data_isolation.test.js       # Cross-tenant multi-tenant data isolation & RBAC
└── security_uploads.test.js     # Binary magic bytes, cascade deletion & rate limiting
```

---

## 3. Test Coverage by Module

### Suite 1: Authentication & Access (`tests/auth.test.js`)
- Patient registration with role validation.
- Password hashing using `bcryptjs`.
- JWT generation and payload verification.
- Rejection of invalid passwords with HTTP 401.
- Token expiration and rejection of unauthenticated requests.

### Suite 2: Personal Memories (`tests/memories.test.js`)
- CRUD operations on autobiographical memories.
- Multi-criteria filtering by category (`Family`, `Events`, `Places`, `Personal Experiences`, `Routine`).
- Substring search in memory titles and descriptions.
- Audit trail logging in `audit_logs` table.

### Suite 3: People, Objects & Care Reminders (`tests/people_objects.test.js`)
- Creating and listing recognized family members and clinicians.
- Enrolling domestic objects and updating current locations.
- Appending chronological entries to `object_history`.
- Toggling care reminder completion status (`pending` &harr; `completed`).

### Suite 4: Cognitive Assistance & Caregiver Access (`tests/assistance_caregiver.test.js`)
- Recording cognitive assistance inquiry events.
- Generating 7-day observational difficulty pattern profile.
- Progressive 3-tier adaptive assistance:
  - **Level 1 (Subtle Orientation):** Minimal conversational cue.
  - **Level 2 (Relational Anchor):** Categorical context without direct answers.
  - **Level 3 (Explicit Identification):** Complete, reassuring, verified factual answer.
- Caregiver dashboard access enforcement.
- Blocking unauthorized caregivers from viewing unlinked patient records.

### Suite 5: Multimodal AI & Semantic Engine (`tests/ai_multimodal.test.js`)
- Health check confirms multimodal AI capability.
- Gemini RAG response grounded strictly in verified SQLite memories.
- Semantic vector retrieval using cosine similarity over embeddings.
- Personal Knowledge Graph node and edge linking.
- Knowledge Graph duplicate detection and entity merge.
- Computer Vision face recognition with Euclidean distance threshold ($\le 0.40$).
- Blocking unknown visitor faces without forced matching.
- Object detection frame processing, updating last-seen location and history.
- Multilingual voice interaction across English, Hindi, and Odia.
- Contradiction detection triggering exact caregiver review disclaimers.
- Photographic memory upload defaulting strictly to `unverified`.

### Suite 6: Full Integration Journey (`tests/integration.test.js`)
- Full simulation of patient onboarding, logging memories, recording contacts, asking the AI memory assistant for orientation, and caregiver verification of pending records.

### Suite 7: Data Isolation & Permissions (`tests/data_isolation.test.js`)
- **Tenant Isolation:** Patient B cannot access, list, update, or delete Patient A memories, contacts, objects, or reminders.
- **Unauthorized Caregiver Blocking:** Unlinked caregiver receives HTTP 403 Forbidden attempting to access Patient A.
- **Dynamic Authorization:** Patient A authorizes caregiver via `/api/settings/caregivers`; caregiver immediately gains access.
- **Revocation Enforcement:** Patient A revokes caregiver access; caregiver immediately receives HTTP 403 Forbidden.
- **AI Context Isolation:** Patient B's AI conversational context never reveals Patient A's private belongings or memories.

### Suite 8: Security & File Storage (`tests/security_uploads.test.js`)
- **MIME Whitelist:** Non-image MIME types (PDF, shell scripts) rejected with HTTP 400.
- **Magic Byte Verification:** Spoofed files claiming to be JPEG but containing non-image bytes rejected with HTTP 400.
- **Safe Persistence:** Valid JPEG buffer stored with safe UUID filename (`patient_<id>_<uuid>.jpg`) in `uploads/`.
- **Cascade Deletion:** Deleting a memory completely unlinks the physical file from disk.
- **Rate Limiting:** Auth endpoint enforces HTTP 429 Too Many Requests after 20 attempts within 15 minutes.
- **SQLite Pragmas:** Verifies `busy_timeout = 5000` and `foreign_keys = 1`.
- **Security Headers:** Confirms `X-Content-Type-Options: nosniff`.

---

## 4. Verification Results Summary

```
Total Test Suites: 8
Total Test Cases:  41
Passed Tests:      41 (100%)
Failed Tests:      0
Skipped Tests:     0
Suite Execution:   ~1.4 seconds
```
