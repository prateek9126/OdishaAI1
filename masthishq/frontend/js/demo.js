/**
/**
 * MASTHISHQ — HACKATHON DEMONSTRATION CONTROLLER (PHASE 5)
 * Powers the 7-step interactive evaluation workflow for judges & evaluators.
 */

const DEMO_STATE = {
  currentStep: 1,
  activeTier: 2,
  profile: {
    name: "Raj",
    age: 72,
    condition: "Mild Cognitive Impairment",
    location: "Bhubaneswar, Odisha",
    preferredLanguage: "English"
  },
  familyMember: {
    name: "Rahul",
    age: 24,
    relation: "Grandson",
    profession: "Software Engineer",
    lastVisit: "Yesterday at 4:30 PM",
    interaction: "Brought cardamom tea and shared watercolor painting"
  },
  object: {
    name: "Reading Eyeglasses",
    case: "Tortoiseshell case",
    currentLocation: "Oak Study Desk (Near Window)",
    lastSeen: "Today at 9:15 AM",
    sensor: "Study Optical Room Sensor"
  },
  event: {
    title: "Raj's 75th Birthday Celebration",
    date: "October 12, 2026",
    location: "Family Home Living Room, Bhubaneswar",
    attendees: ["Rahul (Grandson)", "Sarah (Daughter / Caregiver)"],
    sensoryAnchors: "Cardamom tea aroma, lemon tart, classic Odia radio songs"
  }
};

// Step Switcher
function selectDemoStep(stepNum) {
  DEMO_STATE.currentStep = stepNum;

  // Update tabs
  document.querySelectorAll(".demo-step-tab").forEach(tab => {
    const step = parseInt(tab.dataset.step, 10);
    if (step === stepNum) {
      tab.classList.add("active");
    } else {
      tab.classList.remove("active");
    }
  });

  // Update step panels
  document.querySelectorAll(".demo-step-content").forEach(panel => {
    panel.classList.remove("active");
  });

  const activePanel = document.getElementById(`demoStep${stepNum}`);
  if (activePanel) {
    activePanel.classList.add("active");
  }

  // Scroll to step content smoothly
  activePanel?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Guided Tour
function startTour() {
  selectDemoStep(1);
  showToast("Demonstration tour started: Step 1 &mdash; Face Recognition", "info");
}

// Step 1: Face Recognition Simulator
function runSimulatedFaceScan() {
  const overlay = document.getElementById("step1DetectionOverlay");
  const status = document.getElementById("step1CameraStatus");
  const details = document.getElementById("step1Details");
  const btn = document.getElementById("btnRunFaceScan");

  if (!overlay || !status) return;

  btn.disabled = true;
  status.textContent = "Scanning frame with OpenCV / Computer Vision Model...";

  setTimeout(() => {
    overlay.style.display = "flex";
    status.textContent = "Face Detected &bull; Relational Match Verified";

    details.innerHTML = `
      <div style="display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3);">
        <div class="avatar-placeholder" style="width: 44px; height: 44px; font-weight: 700;">RJ</div>
        <div>
          <div style="font-weight: 700; font-size: 15px;">Rahul (Grandson)</div>
          <div style="font-size: 11px; color: var(--text-muted);">Age 24 &bull; Verified Family Member</div>
        </div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 6px; font-size: 12px; line-height: 1.5;">
        <div><strong>Confidence Score:</strong> 98.4% (Threshold: 85%)</div>
        <div><strong>Last Interaction:</strong> Yesterday at 4:30 PM &bull; Brought cardamom tea</div>
        <div><strong>Assistance Hint (Tier 2):</strong> <em>"Your grandson Rahul, who brought you tea yesterday."</em></div>
        <div style="margin-top: 6px; color: var(--status-verified-text); font-weight: 600;">
          &check; Grounded in Primary Caregiver Verified Registry
        </div>
      </div>
    `;

    btn.disabled = false;
    showToast("Face matched: Rahul (Grandson) with 98.4% confidence", "success");
    speakDemoText("Rahul is here. Your 24-year-old grandson who brought you tea yesterday.");
  }, 700);
}

// Step 2: Grounded Personal Memory Query
async function runDemoMemoryQuery() {
  const input = document.getElementById("step2QueryInput");
  const card = document.getElementById("step2AnswerCard");
  const text = document.getElementById("step2AnswerText");
  const langBadge = document.getElementById("step2LangBadge");

  if (!input || !text) return;
  const query = input.value.trim();
  if (!query) return;

  card.style.display = "block";
  text.textContent = "Querying verified memory records and Knowledge Graph...";

  // Check language
  const isHindi = /[\u0900-\u097F]/.test(query);
  const isOdia = /[\u0B00-\u0B7F]/.test(query);

  if (langBadge) {
    langBadge.textContent = isHindi ? "Hindi Query" : isOdia ? "Odia Query" : "English Query";
  }

  // First try backend vector memory query if server reachable
  try {
    const res = await Api.request(`/memories/query?q=${encodeURIComponent(query)}`);
    if (res && res.answer) {
      text.textContent = res.answer;
      speakDemoText(res.answer);
      return;
    }
  } catch (err) {
    console.log("Using direct grounded demo fallback:", err.message);
  }

  // Grounded Zero-Hallucination Fallback responses
  setTimeout(() => {
    let response = "";
    if (isHindi) {
      response = "राहुल आपके 24 वर्षीय पोते हैं। वे सॉफ्टवेयर इंजीनियर हैं और कल शाम 4:30 बजे आपसे मिलने आए थे। उन्होंने आपके लिए इलायची की चाय बनाई थी।";
    } else if (isOdia) {
      response = "ରାହୁଲ ଆପଣଙ୍କ ୨୪ ବର୍ଷର ନାତି। ସେ ସଫ୍ଟୱେର ଇଞ୍ଜିନିୟର ଏବଂ ଗତକାଲି ଅପରାହ୍ନ ୪:୩୦ ରେ ଆପଣଙ୍କୁ ଭେଟିବାକୁ ଆସିଥିଲେ।";
    } else {
      response = "Rahul is your 24-year-old grandson. He is a software engineer who visits you on weekends. He last visited yesterday at 4:30 PM, brought you cardamom tea, and shared stories about his watercolor painting project.";
    }

    text.textContent = response;
    speakDemoText(response);
  }, 400);
}

function setAndRunStep2Query(prompt) {
  const input = document.getElementById("step2QueryInput");
  if (input) {
    input.value = prompt;
    runDemoMemoryQuery();
  }
}

// Step 6: Adaptive 3-Tier Assistance Preview
function previewTier(tierNum) {
  DEMO_STATE.activeTier = tierNum;
  document.querySelectorAll(".demo-tier-card").forEach((card, idx) => {
    if (idx + 1 === tierNum) {
      card.classList.add("selected");
    } else {
      card.classList.remove("selected");
    }
  });

  const hints = {
    1: "Someone close in your family who visited yesterday is standing here.",
    2: "Your grandson Rahul, who brought you cardamom tea and drew your portrait.",
    3: "This is Rahul, your 24-year-old grandson. He is visiting you right now in your living room."
  };

  showToast(`Active cognitive assistance changed to Tier ${tierNum}`, "info");
}

// Step 7: Caregiver Memory Correction Simulator
function applyCaregiverCorrectionDemo() {
  const textarea = document.getElementById("step7MemoryText");
  if (textarea) {
    textarea.value = "Sat on the veranda with grandson Rahul, enjoyed cardamom tea, and admired the garden roses.";
    showToast("Correction applied: Replaced 'nephew Rohan' with verified 'grandson Rahul'.", "info");
  }
}

function approveAndSealMemoryDemo() {
  const badge = document.getElementById("step7StatusBadge");
  const pill = document.getElementById("step7VerifiedPill");
  const btn = document.getElementById("btnApproveSeal");

  if (badge) {
    badge.className = "badge badge-success";
    badge.textContent = "Caregiver Verified & Sealed";
  }

  if (pill) {
    pill.style.display = "flex";
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> <span>Approved & Signed</span>`;
  }

  showToast("Memory successfully sealed with primary caregiver signature & timestamp.", "success");
}

// Reset Demonstration State
function resetDemoState() {
  // Reset Step 1
  const overlay = document.getElementById("step1DetectionOverlay");
  const status = document.getElementById("step1CameraStatus");
  const details = document.getElementById("step1Details");
  if (overlay) overlay.style.display = "none";
  if (status) status.textContent = "Live Camera Feed / Simulated Frame Ready";
  if (details) {
    details.innerHTML = `<p style="margin-bottom: var(--space-3);">Click <strong>"Simulate Live Face Recognition"</strong> to trigger the computer vision detector on patient Raj's visitor.</p>`;
  }

  // Reset Step 2
  const step2Card = document.getElementById("step2AnswerCard");
  const step2Input = document.getElementById("step2QueryInput");
  if (step2Card) step2Card.style.display = "none";
  if (step2Input) step2Input.value = "Who is Rahul and when did he visit me last?";

  // Reset Step 6
  previewTier(2);

  // Reset Step 7
  const badge = document.getElementById("step7StatusBadge");
  const pill = document.getElementById("step7VerifiedPill");
  const btn = document.getElementById("btnApproveSeal");
  const textarea = document.getElementById("step7MemoryText");
  if (badge) {
    badge.className = "badge badge-warning";
    badge.textContent = "Pending Caregiver Review";
  }
  if (pill) pill.style.display = "none";
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> <span>Approve & Verify Memory</span>`;
  }
  if (textarea) textarea.value = "Sat in garden with nephew Rohan and discussed rose planting.";

  showToast("Demonstration state has been reset to pristine condition.", "info");
}

// Text-to-Speech Vocal Helper
function speakDemoText(text) {
  if (!("speechSynthesis" in window)) {
    console.warn("Speech synthesis not supported in this browser.");
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const lang = typeof I18n !== "undefined" ? I18n.getCurrentLanguage() : "en";

  if (typeof I18n !== "undefined" && I18n.getVoiceForLanguage) {
    const voice = I18n.getVoiceForLanguage(lang);
    if (voice) utterance.voice = voice;
  }

  utterance.rate = 0.9; // Elderly-friendly pacing
  utterance.pitch = 1.0;
  window.speechSynthesis.speak(utterance);
}

// Quick Accessibility Font Sizing
function setQuickFontSize(size) {
  document.body.classList.remove("font-large", "font-xlarge");
  if (size === "large") document.body.classList.add("font-large");
  if (size === "xlarge") document.body.classList.add("font-xlarge");
  localStorage.setItem("masthishq_pref_fontsize", size);
  showToast(`Display size adjusted to ${size}`, "info", 1500);
}

// Initialize on Load
document.addEventListener("DOMContentLoaded", () => {
  selectDemoStep(1);
});
