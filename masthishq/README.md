# MASTHISHQ (मस्तिष्क)
### AI-Powered Cognitive Assistance Platform
**Phases 1, 2, 3 & 4 Complete: Production-Ready Multimodal AI Cognitive Assistance Platform**

Masthishq is a specialized, human-centered cognitive assistance platform designed for individuals experiencing mild to moderate memory difficulties, early-stage dementia, and age-related cognitive changes. By constructing an evidence-grounded **Personal Knowledge Graph** and leveraging **Google Gemini Multimodal AI**, Masthishq connects personal autobiographical events, familiar family members and clinicians, everyday physical belongings, and daily care routines to provide contextual, respectful orientation and reassurance.

---

## 1. Phase 1 Overview

Phase 1 delivers the complete, production-grade frontend user interface adhering strictly to vanilla web technologies and professional healthcare design standards.

### Technology Stack
- **Structure:** Semantic HTML5
- **Styling:** Modular CSS3 (Custom Properties / Design System)
- **Scripting:** Pure Vanilla JavaScript (ES6+)
- **Typography:** Google Fonts (`Inter`, 300 to 700 weights)
- **Icons & Graphics:** Inline stroke-based SVG icons & custom vector diagrams
- **No external frameworks:** Zero React, Next.js, Vue, Angular, Bootstrap, or Tailwind CSS.

### Design Direction & Palette
- **Background:** `#FFFFFF`
- **Primary Typography:** `#111111`
- **Secondary Typography:** `#666666`
- **Borders:** `#E5E5E5`
- **Light Surfaces:** `#F7F7F7`
- **Primary Buttons:** `#111111` (White text `#FFFFFF`)
- **Selected States & Subtle Accents:** `#2563EB`
- **Verification States:** Soft Green `#15803D` / Amber `#B45309`
- **No decorative clutter:** No purple gradients, no pill buttons, no fake counters or metrics, no AI-generated photographs, and no emojis.

---

## 2. Directory Structure

```
masthishq/
│
├── frontend/
│   ├── index.html            # Landing page (Problem, Approach, Features, Process, Security)
│   ├── login.html            # Sign-in page with role demo shortcuts
│   ├── register.html         # Registration page with role selection & proxy consent
│   ├── dashboard.html        # Accessible patient overview dashboard
│   ├── assistant.html        # AI memory assistant conversational interface
│   ├── memories.html         # Personal memory management (CRUD, categories, verification)
│   ├── people.html           # Recognized people directory & linked memories modal
│   ├── objects.html          # Tracked belongings & honest camera permission demo
│   ├── timeline.html         # Chronological vertical memory timeline
│   ├── caregiver.html        # Professional caregiver dashboard & verification queue
│   ├── settings.html         # Accessibility preferences, font scaling, data export
│   ├── privacy.html          # Healthcare cognitive privacy policy
│   ├── terms.html            # Platform terms & non-clinical disclaimer
│   │
│   ├── css/
│   │   ├── style.css         # Core design tokens, typography, public & auth styling
│   │   ├── components.css    # Reusable UI library (buttons, cards, modals, toasts, forms)
│   │   ├── dashboard.css     # App shell layout, sidebar, chat panes, camera scanner
│   │   └── responsive.css    # Responsive breakpoints (desktop, tablet, mobile drawers)
│   │
│   ├── js/
│   │   ├── main.js           # Core state store (localStorage), toasts, modals, accessibility
│   │   ├── navigation.js     # Sidebar drawer, active route highlighting, keyboard traps
│   │   ├── dashboard.js      # Patient dashboard widgets, reminders toggle, quick queries
│   │   ├── assistant.js      # Conversational demo engine, microphone & photo simulation
│   │   ├── memories.js       # Memory CRUD, multi-filter (category, status), search
│   │   ├── people.js         # People CRUD, initials avatar generator, linked memory inspector
│   │   ├── objects.js        # Object tracking, honest getUserMedia camera stream handling
│   │   └── caregiver.js      # Caregiver verification queue, observational pattern logs
│   │
│   └── assets/
│       └── favicon.svg       # Minimalist vector cognitive nexus emblem
│
└── README.md
```

---

## 3. Completed Pages & Functional Highlights

### 1. Landing Page (`index.html`)
- **Header:** Sticky minimalist header with brand mark, section anchor links, and quick login/register CTAs.
- **Hero:** Features the official value proposition: *"Your memories, connected to your everyday life."* Accompanied by a vector visual of the Personal Memory Graph linking people, objects, routines, and autobiographical events.
- **The Problem:** Clinical context outlining challenges in face recognition, event recall, object misplacement, and daily routines.
- **Our Approach:** 4 architectural pillars: Personal Memory Graph, Evidence-Verified Memory, Adaptive Assistance, and Multimodal AI.
- **Core Features:** 6 cards for Memory Retrieval, Face Recognition, Object History, Difficulty Profiling, Adaptive Assistance, and Caregiver Dashboard.
- **How It Works:** 4-step sequence (Capture &rarr; Understand Context &rarr; Retrieve &rarr; Assist).
- **Privacy & Security:** Explicit consent, multi-tier access control, and memory verification.
- **Footer:** Navigation, legal links, and non-emergency clinical disclaimer.

### 2. Login Page (`login.html`)
- Clean authentication card with email and password inputs.
- Quick demonstration shortcuts: *"Log in as Patient (Eleanor)"* and *"Log in as Caregiver (Sarah)"*.
- Form validation and clear notification that persistent cloud authentication will connect in Phase 2.

### 3. Registration Page (`register.html`)
- Account role selection (Patient Profile vs. Caregiver Portal).
- Form validation including email format and password matching.
- Explicit healthcare proxy consent confirmation checkbox linking to privacy and terms documents.

### 4. Patient Dashboard (`dashboard.html`)
- High-legibility, calming interface designed to prevent cognitive anxiety.
- **Ask Masthishq Hero Bar:** Direct question bar with suggested prompt chips (*"Where did I keep my glasses?"*, *"Who is visiting today?"*).
- **Important Memories:** Cards showing verified memories with category badges and caregiver stamps.
- **Upcoming Reminders:** Interactive checkboxes allowing Eleanor to check off completed medication and appointments with instant feedback.
- **Recently Viewed People & Tracked Objects:** Compact status cards with last known locations and interaction timestamps.
- **Recent Assistance Activity:** Observational log of recent queries.

### 5. AI Memory Assistant (`assistant.html`)
- Conversational chat interface connected to Eleanor Vance's memory graph.
- **Demonstration Engine:** Accurately matches memory queries and returns structured answers accompanied by verified memory reference tags.
- **Suggested Question Chips:**
  - *"Who is this person?"* &rarr; Resolves Sarah Jenkins (Daughter/Caregiver) with relationship details.
  - *"Where did I last keep my glasses?"* &rarr; Resolves Bedside Table in Master Bedroom at 8:42 AM.
  - *"What happened during my last family visit?"* &rarr; Resolves Lakehouse Sunday dinner with grandson Leo.
  - *"What are my reminders today?"* &rarr; Provides complete daily schedule.
- **Microphone Simulation:** Simulates voice capture with active state and voice input generation.
- **Photo Upload Demo:** Hidden file input that previews image selection and prompts visual identification.
- **Conversation History:** Switch between previous memory discussions.

### 6. Personal Memories Page (`memories.html`)
- Full client-side CRUD operations stored in `localStorage`.
- Category tabs: *All, Family, Events, Places, Personal Experiences*.
- Real-time search by keyword, title, source, or linked person.
- Verification status filter (*Verified* vs. *Pending Review*).
- **Add Memory Modal:** Form with title, category, date, description, linked people, source, and supporting evidence.
- **View Details Modal:** Complete inspection of evidence metadata.
- **Edit & Delete Actions:** Interactive editing with confirmation dialogs.

### 7. Recognized People Page (`people.html`)
- Directory of recognized relatives, friends, and care team members.
- Initials-based clean avatar placeholders (no fake AI stock photos).
- Cards display relationship, last interaction date, contact number, memory count, and notes.
- **View Associated Memories:** Opens a modal filtering all memories linked to that specific person.
- **Add / Edit Profile:** Modals for updating contacts.

### 8. Object Memory Management (`objects.html`)
- **Honest Camera Demonstration:** Includes a prominent *"Request Camera Access"* button that negotiates browser `navigator.mediaDevices.getUserMedia` video permissions. Renders a live preview stream with a disconnect option.
- **Clear Engineering Truth:** Explicitly displays that camera video is live for preview testing, while computer vision object detection models connect in Phase 2.
- **Tracked Objects Grid:** Shows name, last known location, last detected time, and routine notes.
- **Location History Modal:** Shows timestamped audit trail of where items were previously detected.
- **Update Location Modal:** Allows manual logging of new locations.

### 9. Memory Timeline (`timeline.html`)
- Chronological vertical timeline connecting recent family events, clinical checkups, residential milestones, and long-term memories (e.g. 1978 wedding anniversary).
- Displays date, location, associated people, and supporting evidence notes.

### 10. Caregiver Dashboard (`caregiver.html`)
- Tailored for family caregivers (Sarah Jenkins) and attending clinicians.
- **Patient Overview Card:** Displays Eleanor Vance's age, last active status, and online device connectivity.
- **Pending Memory Verification Queue:** Interactive table where submitted memories can be reviewed and clicked *"Approve"* (instantly updates status to verified across all views) or *"Flag / Edit"*.
- **Recurring Assistance Requests:** Factual frequency bars (e.g., glasses location inquiries, medication timing checks) without speculative clinical scores or diagnoses.
- **Care Routine Schedule:** Upcoming appointments and medication checklist.

### 11. User Settings & Accessibility (`settings.html`)
- **Accessibility Adjustments:**
  - Dynamic Font Size Scaler: Standard, Large (+15%), Extra Large (+30%). Updates `<body>` styles in real-time.
  - High Contrast Mode toggle.
  - Reduce Motion toggle.
- **Language & Speech Preferences:** Voice speed and language selectors.
- **Notification Preferences:** Medication alerts, daily orientation summary, caregiver digests.
- **Data Export & Cache Management:** Download memory space as structured JSON, or reset demonstration cache.

### 12. Privacy Policy (`privacy.html`)
- Comprehensive, realistic healthcare privacy policy written for vulnerable cognitive health populations.
- Covers proxy consent authority, local-first data processing, multimodal data handling, and patient rights.

### 13. Terms & Conditions (`terms.html`)
- Formal terms emphasizing non-clinical, non-emergency device disclaimers and proxy representation guidelines.

---

## 4. How to Run the Frontend Locally

No build tools, bundlers, or package installations are required.

### Method 1: Python Simple HTTP Server (Recommended)
Open a terminal in the project directory:
```bash
# Navigate to the frontend directory
cd masthishq/frontend

# Launch Python 3 local server
python -m http.server 8000
```
Then visit **`http://localhost:8000`** in any modern web browser.

### Method 2: Node.js / NPX Serve
```bash
cd masthishq/frontend
npx serve .
```

### Method 3: Direct File Opening
You can also open `masthishq/frontend/index.html` directly in Google Chrome, Microsoft Edge, Mozilla Firefox, or Safari. All styles, SVG assets, and scripts use relative paths.

---

## 5. Phase 4 Production Readiness, Security & Testing

Phases 1, 2, 3, and 4 are completely implemented, hardened, and verified with 100% automated test coverage:

1. **Security & File Upload System:**
   - Dedicated `FileStorageService` enforces binary magic byte inspection (JPEG, PNG, WebP), 5MB size clamp, and directory traversal guards.
   - Server-side cryptographic UUID filenames prevent filename manipulation.
   - Cascade deletion cleans up physical files from disk upon memory or account removal.
2. **Access Control & Dynamic Caregiver Permissions:**
   - Dynamic caregiver authorization and instant revocation via `/api/settings/caregivers`.
   - Revocation takes effect immediately, blocking unauthorized access with HTTP 403 Forbidden.
3. **Dedicated Rate Limiting & Denial-of-Service Defense:**
   - Authentication brute-force limiter (max 20 attempts per 15 min window; returns 429).
   - AI assistant rate limiter (max 40 requests per min window; returns 429).
4. **Biometric Privacy & Log Redaction:**
   - Deep recursive redaction of facial vectors, tokens, passwords, and base64 buffers in all logger output.
5. **Database Reliability:**
   - SQLite WAL mode, `busy_timeout = 5000ms`, `foreign_keys = ON`, and 14 performance indexes.
6. **Automated Test Suite (41 Tests, 100% Passing):**
   - 8 test suites: `auth.test.js`, `memories.test.js`, `people_objects.test.js`, `assistance_caregiver.test.js`, `ai_multimodal.test.js`, `integration.test.js`, `data_isolation.test.js`, `security_uploads.test.js`.
   - Native `node:test` execution completes in ~1.4 seconds with zero test failures (`npm test`).
7. **Cloud Deployment Ready:**
   - Unified blueprint `render.yaml` with persistent disk for backend and static frontend.
   - Edge reverse-proxy configuration `vercel.json` and `frontend/_redirects`.
   - Migration and seed CLI `npm run db:init`.

---

## 6. Documentation Suite

- **[REST API Documentation](../docs/API_DOCUMENTATION.md):** Complete OpenAPI-style reference covering all 30+ endpoints.
- **[Security Architecture & Privacy Policy](../docs/SECURITY.md):** Threat model, RBAC isolation, biometric privacy, and rate limiting.
- **[Cloud Deployment Guide](../docs/DEPLOYMENT.md):** Step-by-step instructions for Render, Vercel, Netlify, and Linux VPS.
- **[Testing Documentation](../docs/TESTING.md):** Detailed test breakdown and execution commands.
