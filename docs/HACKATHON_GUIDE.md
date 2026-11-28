# Masthishq — Hackathon Demonstration & Evaluation Guide

> **Project Name:** Masthishq (मस्तिष्क / ମସ୍ତିଷ୍କ — Mind / Cognitive Core)  
> **Mission:** Restoring relational identity, cognitive autonomy, and peace of mind for individuals with Mild Cognitive Impairment (MCI) and early Alzheimer's through evidence-verified personal memory intelligence.  
> **Phase Completed:** Phase 5 — Real-World Readiness, Advanced UX & Evaluation Environment.

---

## 1. 3-Minute Elevator Pitch (Judge Presentation Script)

> *"Judges, worldwide over 55 million people live with cognitive decline. In India alone, millions experience Mild Cognitive Impairment. But the deepest tragedy of memory loss isn't just forgetting where you left your keys — it is the painful, terrifying moment when you look into the eyes of your own grandchild and can't recall their name.*
> 
> *Generic conversational AI chatbots fail these patients dangerously. They hallucinate non-existent family events, guess medical regimens, or simply blurt out raw facts that strip patients of their natural dignity and mental exercise.*
> 
> *Enter **Masthishq**. Masthishq is an AI-powered cognitive assistance system built on three core pillars:*
> 1. ***Cognitive Difficulty Profiling:*** Rather than assuming a static impairment, Masthishq dynamically models patient disorientation patterns across facial recognition, temporal orientation, and spatial recall.
> 2. ***Evidence-Verified Memory Graph:*** Every memory, face, and medication schedule is anchored in an auditable personal knowledge graph verified by primary caregivers and corroborated by physical photos, calendar metadata, and physician notes. Zero hallucination.
> 3. ***Adaptive 3-Tier Assistance:*** Instead of replacing human thinking, Masthishq scaffolds hints. If patient Raj hesitates upon seeing his grandson Rahul, Tier 1 offers a gentle subtle clue ('Someone in your family who visited yesterday is here'). Tier 2 provides a relational anchor ('Your grandson Rahul, who brought you cardamom tea'). Tier 3 gives explicit identification.
> 
> *With native multilingual support in English, Hindi, and Odia, local computer vision, and offline data sovereignty, Masthishq preserves memory without sacrificing patient independence or privacy."*

---

## 2. 7-Step Live Hackathon Walkthrough (`frontend/demo.html`)

Our dedicated demonstration portal provides an interactive 7-step evaluation walkthrough using our demonstration profile:
- **Patient:** Raj (72 years old, Mild Cognitive Impairment)
- **Family Member:** Rahul (24 years old, software engineer, grandson)
- **Location:** Family Home (Bhubaneswar, Odisha)
- **Belonging:** Reading Eyeglasses (tortoiseshell case)
- **Milestone Event:** Raj's 75th Birthday Gathering

| Step | Capability | Action to Demonstrate | Key Technical Insight |
|---|---|---|---|
| **1. Face Recognition** | Computer Vision & Relational Matching | Click **"Simulate Live Face Recognition"** in Step 1. | 98.4% confidence bounding box appears over Rahul; matches against caregiver-verified face registry; suppresses unknown stranger false-positives. |
| **2. Grounded Memory Retrieval** | Zero-Hallucination Vector Search | Click Quick Prompt **"Who is Rahul?"**, or try **"राहुल कौन है?"** or **"ରାହୁଲ କିଏ?"**. | Multilingual cross-lingual synonym mapper bridges Devanagari and Odia to SQLite vector embeddings, returning grounded response with source citation. |
| **3. Object Memory** | Spatial Timeline Tracking | View Reading Eyeglasses location card & history timeline. | Distinguishes current location (Oak Study Desk near window, 9:15 AM) from past location history (bedside table, living room). |
| **4. Memory Reconstruction** | Multi-hop Context Assembly | Click **"Listen to Memory Narration"** on 75th Birthday Celebration card. | Synthesizes interconnected people (Rahul, Sarah), sensory anchors (cardamom tea, lemon tart, classic Odia songs), and audio playback via Web Speech API. |
| **5. Evidence Verification** | Sovereign Data Provenance | Inspect Side-by-Side Verification Table. | Shows SHA-256 integrity hash, photo EXIF timestamp, calendar match, and primary caregiver certification. Unverified patient claims remain flagged pending review. |
| **6. Adaptive Assistance** | 3-Tier Cognitive Scaffolding | Click through Tier 1 (Subtle), Tier 2 (Relational Anchor), and Tier 3 (Explicit). | Demonstrates how the system preserves patient neuroplasticity by providing minimum necessary cognitive scaffolding. |
| **7. Caregiver Oversight** | Caregiver Sovereignty & Audit | Click **"Apply Correction"** and **"Approve & Verify Memory"**. | Demonstrates how family caregivers resolve confusion (correcting 'nephew Rohan' to 'grandson Rahul') and seal the memory into the permanent knowledge graph. |

---

## 3. Core Architectural Innovations

### Innovation A: Cognitive Difficulty Profiling
- **Real-Time Interaction Logging:** Automatically tags interaction encounters with categories: `person_recall`, `object_location`, `event_recall`, `routine_schedule`, `spatial_orientation`.
- **Difficulty Score Calculation:** Aggregates rolling success ratios and prompt assistance tiers to compute an adaptive difficulty score (0.0 to 1.0).
- **Proactive Interventions:** When difficulty metrics spike in spatial or person recall, the platform automatically raises cognitive scaffolding from Tier 1 to Tier 2.

### Innovation B: Evidence-Verified Memory Engine
- **Auditable Provenance:** Every memory possesses a `verification_status`:
  - `caregiver_verified`: Confirmed by registered family caregiver.
  - `evidence_supported`: Backed by image EXIF metadata or calendar invite.
  - `unverified`: User-generated note; never served as factual ground truth without disclaimer.
- **Contradiction Detection:** Semantic vector comparisons flag conflicts between incoming notes and verified ground truth, notifying the caregiver immediately.

### Innovation C: Multilingual Adaptive Cognitive Assistance
- **3-Tier Assistance Engine:**
  - **Tier 1 (Subtle):** Preserves autonomy with gentle cues.
  - **Tier 2 (Relational Anchor):** Connects emotional context, shared activities, and sensory anchors.
  - **Tier 3 (Explicit):** Full clarity for acute disorientation.
- **Cross-Lingual Retrieval:** Built-in semantic token expansion bridges English, Hindi (`hi`), and Odia (`or`) without leaking private data to external translation cloud providers.

---

## 4. Privacy, Safety & Ethical Architecture

1. **Healthcare Data Sovereignty:** Patient memories, voice notes, and face recognition features are stored in an encrypted local SQLite database under user and caregiver custody.
2. **Local Computer Vision:** Facial recognition and object tracking operate on local embeddings. Raw video feeds are never streamed or persisted without explicit consent.
3. **No Autonomous Clinical Claims:** Prominent disclaimers across all views affirm that Masthishq is a cognitive orientation tool, not medical treatment.
4. **Caregiver Verification Gate:** The AI cannot autonomously elevate an unverified hypothesis into verified truth. Caregivers retain absolute veto power.

---

## 5. Judge Q&A Cheat Sheet

**Q: Why vanilla JavaScript, HTML5, and CSS3 instead of React or Next.js?**  
*A: Healthcare accessibility and performance. Elderly patients frequently use low-power tablets or devices with constrained memory. A framework-free vanilla frontend guarantees instant load times, zero bundle bloat, zero hydrations errors, and maximum long-term maintainability.*

**Q: What happens when the internet connection drops?**  
*A: Masthishq features offline-first architecture. All SQLite knowledge graphs, tracked object locations, contact directories, and cached audio cues remain fully operational offline. The UI displays an accessible offline banner and gracefully queues modifications until connectivity resumes.*

**Q: How do you handle non-English speakers in regional India?**  
*A: Masthishq natively supports English, Hindi, and Odia. Our cross-lingual semantic pipeline expands Devanagari and Odia queries into relational concepts, and our Web Speech API integration automatically selects appropriate regional TTS voices.*
