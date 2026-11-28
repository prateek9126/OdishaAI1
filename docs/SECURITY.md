# MASTHISHQ SECURITY ARCHITECTURE & PRIVACY POLICY

## Production Security, Data Isolation & Biometric Privacy Standard

Masthishq processes sensitive health, autobiographical, and biometric information for individuals experiencing cognitive decline. Security is not an afterthought; it is built into every architectural layer.

---

## 1. Threat Model & Defensive Controls

| Threat Vector | Potential Impact | Defensive Mitigation in Masthishq |
| :--- | :--- | :--- |
| **Cross-Tenant Data Leakage** | Patient B reads Patient A memories or contact records. | Strict parameterization by authenticated `req.targetPatientId` on all database queries; tests prove 404/403 isolation. |
| **Unauthorized Caregiver Access** | Disconnected or revoked caregiver monitors a patient. | Dynamic caregiver-patient permission bridge (`caregiver_patients` table); instantaneous 403 Forbidden upon revocation. |
| **Credential Brute-Force** | Attacker attempts password guessing on `/api/auth/login`. | Dedicated `authRateLimiter` enforces maximum 20 attempts per 15-minute window; returns 429 Too Many Requests. |
| **AI Denial-of-Service / Cost Drain** | Malicious bot loops queries through Google Gemini API. | Dedicated `aiRateLimiter` enforces 40 queries per minute per IP; fallbacks to local grounded search if rate-limited. |
| **Malicious File Upload / RCE** | Attacker uploads web shell or executable disguised as JPEG. | Binary magic byte validation (`FileStorageService`), 5MB size clamp, server-generated UUID filenames, traversal checks. |
| **Biometric Privacy Violation** | Facial feature vectors exposed in application logs or dumps. | Mathematical normalization to unit sphere; deep recursive log redaction in `logger.js`; no raw facial biometric telemetry stored. |
| **SQL Injection** | Attacker bypasses authentication or extracts tables. | 100% parameterized statements with `better-sqlite3`; zero string interpolation or SQL concatenation. |
| **XSS / Content Sniffing** | Script injection via uploaded memory title or note. | Server-side string sanitization (`validator.js`), `Helmet` headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`). |

---

## 2. Role-Based Access Control (RBAC) & Multi-Tenant Isolation

### Role Taxonomy
1. **Patient (`patient`):**
   - Owns their autobiographical memory records, recognized people, domestic belongings, and daily care reminders.
   - Retains sovereign control over caregiver access.
   - Can grant access to caregivers via email or revoke access at any time with immediate effect.
   - Can export memory space to JSON or permanently delete their account and records.
   - Cannot verify their own memories as clinically certified (status remains `patient_report` or `unverified`).

2. **Caregiver (`caregiver`):**
   - Designated family member, authorized home aide, or clinical provider.
   - Can only view records of patients who have explicitly granted active access in `caregiver_patients`.
   - Authorized to review unverified memory records and confirm them (`caregiver_verified` or `evidence_supported`).
   - Accesses observational assistance logs to monitor forgetting patterns.
   - Cannot view records of unauthorized patients; attempting to do so yields `403 Forbidden`.

3. **Administrator (`admin`):**
   - System maintenance and diagnostic auditing only.

### Isolation Verification
Every controller route resolves the target patient ID using the middleware `resolveTargetPatient`:
```javascript
function resolveTargetPatient(req, res, next) {
  if (req.user.role === 'patient') {
    req.targetPatientId = req.user.id;
    return next();
  }
  // For caregivers, verifies active link in caregiver_patients table
  const link = db.prepare(`
    SELECT id FROM caregiver_patients
    WHERE caregiver_id = ? AND patient_id = ? AND status = 'active'
  `).get(req.user.id, requestedPatientId);

  if (!link) {
    return errorResponse(res, 'Unauthorized: You do not have authorization to access this patient\'s records.', 403);
  }
  req.targetPatientId = requestedPatientId;
  next();
}
```

---

## 3. Biometric & Facial Recognition Security

Facial recognition assists patients with prosopagnosia (face blindness) without compromising ethical biometric privacy.

1. **Local Vector Representation:**
   - Masthishq does not store raw high-resolution facial biometric crops on external public CDNs.
   - Enrolled faces are converted to normalized Euclidean vector embeddings.
2. **Anti-Hallucination & Honest Rejection:**
   - Facial recognition implements a strict distance threshold ($\le 0.40$).
   - If an unrecognized visitor appears, the system outputs `identified: false` ("Unknown visitor").
   - Under no circumstances does the system force-match an unknown visitor to an enrolled family member.
3. **Biometric Log Sanitization:**
   - The production logger (`logger.js`) deeply sanitizes all outbound console messages and diagnostic logs.
   - Facial vectors (`feature_vector`, `face_embedding`), JWT tokens (`token`, `authorization`), and base64 payloads (`imageBase64`) are automatically replaced with `"[REDACTED]"`.

---

## 4. File Upload & Media Storage Hardening

User photographs uploaded to `/api/memories/upload` pass through five distinct defensive gates in `FileStorageService.js`:

1. **Data URI & MIME Validation:**
   - Allowed MIME types are strictly restricted to `image/jpeg`, `image/png`, and `image/webp`. All other types (PDFs, shell scripts, HTML, executables) are rejected with `400 Bad Request`.
2. **Binary Magic Byte Inspection:**
   - File extensions and client MIME headers are untrusted. The service inspects binary headers directly:
     - JPEG: `0xFF 0xD8 0xFF`
     - PNG: `0x89 0x50 0x4E 0x47`
     - WebP: `RIFF` at offset 0 and `WEBP` at offset 8.
   - Uploads with mismatched or spoofed signatures are immediately rejected.
3. **Strict Size Restriction:**
   - Enforces a 5MB limit (`MAX_UPLOAD_SIZE_BYTES=5242880`).
4. **Server-Generated Cryptographic Filenames:**
   - Client filenames (e.g., `../../etc/passwd` or `shell.php`) are completely discarded.
   - The server assigns a safe UUID filename: `patient_<id>_<uuid>.<ext>`.
5. **Path Traversal & Static Delivery Guards:**
   - Destination paths are normalized and verified to reside strictly within `uploads/`.
   - Upload directory static serving is configured with `X-Content-Type-Options: nosniff` to prevent browser MIME-type confusion attacks.
6. **Physical Cascade Deletion:**
   - Deleting a memory or deleting an entire account unlinks all physical files from disk.

---

## 5. Database Reliability & SQLite Hardening

Masthishq utilizes SQLite via `better-sqlite3` with production-grade reliability pragmas:

- **Write-Ahead Logging (WAL):** Enabled via `db.pragma('journal_mode = WAL')` for concurrent, non-blocking readers.
- **Busy Timeout:** Configured to `5000ms` (`db.pragma('busy_timeout = 5000')`) to prevent `SQLITE_BUSY` lock contention during concurrent API requests.
- **Foreign Key Constraints:** Explicitly enabled via `db.pragma('foreign_keys = ON')` to maintain referential integrity across the 15 relational tables.
- **Performance Indexes:** 14 dedicated composite B-tree indexes cover high-frequency queries (`patient_id`, `category`, `status`, `event_date`, `created_at`).

---

## 6. GDPR Compliance & Right to Be Forgotten

Under GDPR, CCPA, and healthcare privacy standards, patients retain the sovereign right to permanently delete all personal cognitive records:

- Triggered via `DELETE /api/settings/data` or Settings UI "Delete Account & Erase Data".
- Performs atomic, cascading deletion across all 15 database tables.
- Unlinks all physical photos and uploaded evidence from server disk storage.
- Revokes active sessions and clears authentication credentials.
