<<<<<<< HEAD
# MASTHISHQ (मस्तिष्क / ମସ୍ତିଷ୍କ)
## AI-Powered Cognitive Assistance Platform for Memory Support
### Full-Stack Multimodal AI Engine (Phases 1-8 Complete: Advanced AI Intelligence, Multimodal Reasoning & Real-World Validation)

Masthishq is a specialized, human-centered cognitive assistance platform designed for individuals experiencing mild to moderate memory difficulties, early-stage dementia, and age-related cognitive changes.

Built with an unwavering commitment to dignity, accessibility, clinical responsibility, and data privacy, Masthishq combines an authoritative **SQLite** relational memory core, a **Personal Knowledge Graph**, and **Google Gemini Multimodal AI** with progressive 3-tier cognitive orientation, predictive intelligence, unified multimodal reasoning, and real-world scenario validation.

---

## Technology Stack

- **Frontend:** Semantic HTML5, Modular CSS3, Pure Vanilla JavaScript (ES6+), Inter typography, custom SVG iconography. Strictly zero frontend frameworks (no React, Next.js, Vue, Angular, Tailwind, or Bootstrap).
- **Backend:** Node.js, Express.js.
- **Authoritative Database:** SQLite with `better-sqlite3`, WAL mode, busy timeout 5000ms, foreign key constraints enabled (25 tables active).
- **Multimodal AI & RAG:** Google Gemini API (`gemini-1.5-flash`), `text-embedding-004`, local vector similarity engine with in-memory TTL caching and request timeouts.
- **Computer Vision & Audio:** Face recognition Euclidean distance matching, object detection tracking, Web Speech API with backend transcription across English, Hindi, and Odia.
- **Automated Test Coverage:** 88 automated unit, integration, and scenario tests passing with 0 failures (`npm --prefix backend test`).
- **Phase 8 Innovations (Advanced AI Intelligence, Multimodal Reasoning & Real-World Validation):**
  - **Advanced Personal Memory Reasoning:** Deep relationship reasoning between People, Family members, Events, Photographs, Locations, Objects, Conversations, and Dates without inventing missing details.
  - **Unified Multimodal Understanding:** Cohesive retrieval pipeline handling text, photographs, voice, and object images without inferring personal relationships from physical appearance alone.
  - **Memory Accuracy & Conflict Resolution:** Duplicate memory detection, conflicting event detection ("I found different dates for this event. Please ask your caregiver to verify the correct date."), source reliability scoring, and verification audit trails. Never automatically overwrites verified memories.
  - **Personalized AI Assistance Modes:** Three distinct assistance modes: `SIMPLE` (concise answers), `CONTEXTUAL` (related personal memories), and `DETAILED` (expanded context and evidence citations).
  - **Contextual Dialogue Resolution:** Multi-turn follow-ups (e.g. "Who is Rahul?" &rarr; "When did he last visit?" &rarr; "What did we do?"), resolving shared subject entities and temporal context.
  - **Intelligent Memory Discovery Hub:** Discovers autobiographical memories through intuitive lenses: by family member, by month/season, celebrations, and photo collections.
  - **AI Performance & Reliability:** Configurable Gemini request timeouts (8000ms), safe in-memory TTL caching for embeddings, and operational telemetry monitoring.
  - **10 Real-World Scenarios Validated:** Full synthetic scenario test suite verifying familiar people, missing objects, photographs, unknown individuals, contradictions, family events, voice interaction, unrecorded events, caregiver corrections, and patient data isolation.
- **Phase 7 Innovations (Predictive Cognitive Intelligence, Environmental Awareness & Advanced Personalization):**
  - **Predictive Assistance Engine:** Contextual cognitive prompts derived strictly from scheduled events, approaching routines, and recurring object searches without clinical diagnostic claims.
  - **Environmental Scene Awareness:** Explicit camera scene analysis providing natural domestic room descriptions and belonging recognition with zero continuous surveillance.
  - **Three-Way Object Location Contrast:** Strictly distinguishes (1) current live camera visual detection, (2) last recorded database location, and (3) most frequent habitual historical location.
  - **Multi-Entity Memory Connections:** Deep relationship graph linking autobiographical memories, people, objects, photographs, and adjacent timeline events with chronological narratives.
  - **Multi-Scale Intelligent Timeline:** Day, Week, Month, Milestones, and All-events views with explicit labeling of uncertain memories (`Connection pending caregiver review`).
  - **Multi-Turn Conversation Memory & Coreference:** Resolves pronouns (*he*, *she*, *him*, *her*), object references (*it*, *them*), and temporal anchors (*that day*, *then*) across conversational turns.
  - **Uncertainty & Ambiguity Management:** Detects ambiguous queries (e.g. multiple people named "Rahul"), conflicting dates, and gaps. Prompts the patient for clarification rather than hallucinating and logs records to the caregiver review queue.
  - **Personalized Communication Styles:** Simple (concise, direct), Contextual (relational memory anchors), and Detailed (full evidence citations).
  - **Caregiver Operational Insights:** Factual metrics tracking top assistance categories, habitual belongings, upcoming activities, and pending uncertainty records with zero speculative diagnostic risk scores.
  - **Unified Natural-Language Memory Search:** Single natural-language search endpoint traversing text, people, objects, events, dates, and media attachments.
- **Production Hardening:** Helmet HTTP security headers, dedicated rate limiters for auth and AI, binary magic byte image validation, anti-traversal storage, automated testing suite (70/70 passing).

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js v18.0.0 or higher
- npm v9.0.0 or higher

### 2. Backend Installation & Start
```bash
cd backend
npm install
npm run db:init      # Creates schema & seeds demo records (Eleanor Vance & Sarah Jenkins)
npm start            # Starts backend on http://localhost:5000
```

### 3. Frontend Launch
In another terminal:
```bash
cd frontend
# Serve with any static web server, for example:
npx serve -l 8000 .
# or: python -m http.server 8000
```
Open [http://localhost:8000](http://localhost:8000) in your browser.
- **Patient Dashboard:** `http://localhost:8000/dashboard.html`
- **Hackathon Demo Wizard:** `http://localhost:8000/demo.html`
- **Getting Started Onboarding:** `http://localhost:8000/onboarding.html`
- **Caregiver Portal:** `http://localhost:8000/caregiver.html`

---

## Demonstration Credentials

The database comes pre-seeded with realistic demonstration accounts:

| Role | Account Name | Email Address | Password |
| :--- | :--- | :--- | :--- |
| **Patient** | Eleanor Vance | `eleanor.vance@example.com` | `DemoPassword123!` |
| **Caregiver** | Sarah Jenkins | `sarah.jenkins@example.com` | `DemoPassword123!` |

---

## Automated Verification Suite

Run the full automated test suite covering 70 unit, integration, security, data isolation, Phase 5 workflows, Phase 6 proactive life support, and Phase 7 predictive intelligence tests:
```bash
cd backend
npm test
```
All 70 tests execute in approximately 3.8 seconds with zero external test framework dependencies.

---

## Production Deployment & Documentation

- **[Hackathon Evaluation & Pitch Guide](docs/HACKATHON_GUIDE.md):** 3-minute pitch, 7-step walkthrough guide, and judge Q&A cheat sheet.
- **[REST API Documentation](docs/API_DOCUMENTATION.md):** Complete OpenAPI-style reference covering all 40+ endpoints.
- **[Security Architecture & Privacy](docs/SECURITY.md):** Threat model, RBAC isolation, biometric privacy, magic bytes, and rate limits.
- **[Deployment Guide](docs/DEPLOYMENT.md):** Deployment guides for Render (`render.yaml`), Vercel (`vercel.json`), Netlify (`_redirects`), and Linux VPS.
- **[Testing Documentation](docs/TESTING.md):** Detailed breakdown of test suites and isolation verification.
=======
# OdishaAI1
>>>>>>> a327422433f494bf1f044b01e66b14b9d73a970a
