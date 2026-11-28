/**
 * MASTHISHQ — CORE JAVASCRIPT & STATE MANAGEMENT
 * Healthcare Cognitive Assistance Platform (Phase 1 Frontend)
 */

// Initial Demonstration Dataset (Stored in localStorage for interactive demo)
const INITIAL_DEMO_DATA = {
  patient: {
    name: "Eleanor Vance",
    age: 74,
    emergencyContact: "Sarah Jenkins (Daughter) - +1 (555) 234-5678",
    physician: "Dr. Robert Hayes (Neurologist)",
    lastActive: "12 minutes ago",
    activeProfile: "Patient"
  },
  memories: [
    {
      id: "mem-1",
      title: "Family Sunday Dinner at Lakehouse",
      category: "Family",
      date: "2026-11-15",
      snippet: "Sarah brought homemade vegetable soup. Grandson Leo played chess with me on the porch and showed his school drawings.",
      people: ["Sarah Jenkins", "Leo Jenkins"],
      source: "Confirmed by Daughter Sarah",
      verified: true,
      evidence: "Calendar event match & family photo metadata"
    },
    {
      id: "mem-2",
      title: "Home Address & Key Safe Combination",
      category: "Places",
      date: "2026-10-01",
      snippet: "Residence is 42 Maplewood Avenue, Apartment 3B. Emergency keybox is mounted beside the garden gate.",
      people: ["Sarah Jenkins"],
      source: "Primary Caregiver Verified",
      verified: true,
      evidence: "Residential lease document & verified address registration"
    },
    {
      id: "mem-3",
      title: "Morning Prescription Regimen",
      category: "Personal Experiences",
      date: "2026-11-10",
      snippet: "Donepezil 10mg and daily multivitamin with a full glass of water directly after morning oatmeal.",
      people: ["Dr. Robert Hayes", "Sarah Jenkins"],
      source: "Physician Prescribed",
      verified: true,
      evidence: "Prescription schedule uploaded by Dr. Hayes"
    },
    {
      id: "mem-4",
      title: "Wedding Anniversary with Marcus",
      category: "Events",
      date: "2026-06-12",
      snippet: "Married Marcus Vance on June 12, 1978 at St. Jude's Chapel in Portland. Loved yellow roses and jazz music.",
      people: ["Marcus Vance"],
      source: "Personal Memorial Archive",
      verified: true,
      evidence: "Physical photo album scan & marriage certificate"
    },
    {
      id: "mem-5",
      title: "Rose Garden Planting Plan",
      category: "Personal Experiences",
      date: "2026-11-16",
      snippet: "Planted hybrid tea rose bulbs along the southern fence line. Needs light watering every Tuesday morning.",
      people: ["Maya Patel"],
      source: "Patient Voice Note (Pending Caregiver Review)",
      verified: false,
      evidence: "Voice memo captured Nov 16, 2:15 PM"
    },
    {
      id: "mem-6",
      title: "Physical Therapy Exercise Protocol",
      category: "Personal Experiences",
      date: "2026-11-08",
      snippet: "Gentle ankle flexes and seated balance exercises for 15 minutes every Tuesday and Thursday with Maya.",
      people: ["Maya Patel"],
      source: "Caregiver & Therapist Record",
      verified: true,
      evidence: "Caregiver appointment log"
    }
  ],
  people: [
    {
      id: "person-1",
      name: "Sarah Jenkins",
      initials: "SJ",
      relationship: "Daughter & Primary Caregiver",
      lastInteraction: "Yesterday at 4:30 PM (Dinner & Groceries)",
      phone: "+1 (555) 234-5678",
      memoryCount: 8,
      verified: true,
      notes: "Visits every Tuesday and Sunday. Handles medical appointments and groceries."
    },
    {
      id: "person-2",
      name: "Leo Jenkins",
      initials: "LJ",
      relationship: "Grandson (Age 9)",
      lastInteraction: "Sunday, Nov 15 (Lakehouse Chess Game)",
      phone: "Via Sarah Jenkins",
      memoryCount: 4,
      verified: true,
      notes: "Eleanor's only grandchild. Attends Lincoln Elementary."
    },
    {
      id: "person-3",
      name: "Dr. Robert Hayes",
      initials: "RH",
      relationship: "Neurologist & Clinical Lead",
      lastInteraction: "Clinic consultation on Nov 3, 2026",
      phone: "+1 (555) 876-5432",
      memoryCount: 3,
      verified: true,
      notes: "Quarterly cognitive wellness checkups at Portland Health Center."
    },
    {
      id: "person-4",
      name: "Maya Patel",
      initials: "MP",
      relationship: "Visiting Physical Therapist",
      lastInteraction: "Thursday, Nov 12 at 11:00 AM",
      phone: "+1 (555) 345-6789",
      memoryCount: 2,
      verified: true,
      notes: "Conducts home mobility and balance sessions twice a week."
    },
    {
      id: "person-5",
      name: "Marcus Vance",
      initials: "MV",
      relationship: "Late Husband (1950 - 2022)",
      lastInteraction: "Memorial memory preserved",
      phone: "N/A",
      memoryCount: 12,
      verified: true,
      notes: "Architect and avid watercolor painter. Married 44 years."
    }
  ],
  objects: [
    {
      id: "obj-1",
      name: "Reading Glasses",
      location: "Bedside Table, Master Bedroom",
      lastDetected: "Today at 8:42 AM",
      reminders: "Check before evening reading",
      history: [
        { time: "Today, 8:42 AM", place: "Bedside Table, Master Bedroom" },
        { time: "Yesterday, 7:15 PM", place: "Living Room Coffee Table" },
        { time: "Nov 16, 1:20 PM", place: "Kitchen Breakfast Bar" }
      ]
    },
    {
      id: "obj-2",
      name: "Front Door Keyring",
      location: "Wooden Key Tray, Hallway Console",
      lastDetected: "Today at 7:10 AM",
      reminders: "Ensure hooked before leaving house",
      history: [
        { time: "Today, 7:10 AM", place: "Wooden Key Tray, Hallway Console" },
        { time: "Yesterday, 5:40 PM", place: "Front Door Lock Exterior" }
      ]
    },
    {
      id: "obj-3",
      name: "Daily Pill Organizer",
      location: "Kitchen Counter by Kettle",
      lastDetected: "Today at 9:05 AM",
      reminders: "Take with breakfast oatmeal",
      history: [
        { time: "Today, 9:05 AM", place: "Kitchen Counter by Kettle" },
        { time: "Yesterday, 8:50 AM", place: "Kitchen Counter by Kettle" }
      ]
    },
    {
      id: "obj-4",
      name: "Leather Handbag",
      location: "Living Room Armchair",
      lastDetected: "Yesterday at 6:30 PM",
      reminders: "Contains ID card and transit pass",
      history: [
        { time: "Yesterday, 6:30 PM", place: "Living Room Armchair" },
        { time: "Nov 15, 6:00 PM", place: "Hallway Coat Rack" }
      ]
    }
  ],
  reminders: [
    { id: "rem-1", title: "Morning Medication (Donepezil 10mg)", time: "08:30 AM", completed: true },
    { id: "rem-2", title: "Physical Therapy with Maya Patel", time: "11:00 AM", completed: false },
    { id: "rem-3", title: "Afternoon Check-in Call with Sarah", time: "02:00 PM", completed: false },
    { id: "rem-4", title: "Evening Hydration & Garden Walk", time: "05:30 PM", completed: false }
  ],
  assistanceLogs: [
    { time: "Today, 9:15 AM", query: "Where did I leave my reading glasses?", result: "Bedside Table, Master Bedroom", status: "Verified" },
    { time: "Today, 8:32 AM", query: "Did I take my morning medication?", result: "Confirmed Taken with Water", status: "Logged" },
    { time: "Yesterday, 4:10 PM", query: "Who is visiting me this afternoon?", result: "Sarah Jenkins (Daughter)", status: "Verified" },
    { time: "Nov 16, 2:30 PM", query: "When did we plant the roses?", result: "Rose garden memory logged for review", status: "Pending Review" }
  ]
};

// LocalStorage Helper
const DB = {
  get(key) {
    try {
      const data = localStorage.getItem(`masthishq_${key}`);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      console.warn("Storage read error", e);
      return null;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(`masthishq_${key}`, JSON.stringify(val));
    } catch (e) {
      console.warn("Storage write error", e);
    }
  },
  init() {
    if (!this.get("initialized")) {
      this.set("patient", INITIAL_DEMO_DATA.patient);
      this.set("memories", INITIAL_DEMO_DATA.memories);
      this.set("people", INITIAL_DEMO_DATA.people);
      this.set("objects", INITIAL_DEMO_DATA.objects);
      this.set("reminders", INITIAL_DEMO_DATA.reminders);
      this.set("assistanceLogs", INITIAL_DEMO_DATA.assistanceLogs);
      this.set("initialized", true);
    }
  },
  reset() {
    localStorage.clear();
    this.init();
    showToast("Demonstration data reset to initial state", "info");
    setTimeout(() => window.location.reload(), 500);
  }
};

// Initialize DB immediately
DB.init();

// Apply Accessibility Settings on Load
function applyAccessibilityPreferences() {
  const fontSize = localStorage.getItem("masthishq_pref_fontsize") || "normal";
  const highContrast = localStorage.getItem("masthishq_pref_contrast") === "true";

  document.body.classList.remove("font-large", "font-xlarge");
  if (fontSize === "large") document.body.classList.add("font-large");
  if (fontSize === "xlarge") document.body.classList.add("font-xlarge");

  if (highContrast) {
    document.body.classList.add("high-contrast");
  } else {
    document.body.classList.remove("high-contrast");
  }
}

// Global Toast Notification System
function showToast(message, type = "info", duration = 3500) {
  let container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.className = "toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;

  const iconSvg = {
    success: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>`,
    info: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    warning: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    danger: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`
  }[type] || "";

  toast.innerHTML = `
    <span class="toast-icon">${iconSvg}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <button class="toast-close" onclick="this.parentElement.remove()" aria-label="Close notification">&times;</button>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentElement) toast.remove();
  }, duration);
}

// Modal Helpers
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add("active");
    document.body.style.overflow = "hidden";
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove("active");
    document.body.style.overflow = "";
  }
}

// Accessible Keyboard Navigation & Modal Backdrop Listeners
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-overlay.active").forEach(m => {
      closeModal(m.id);
    });
  }
});

document.addEventListener("click", (e) => {
  if (e.target && e.target.classList.contains("modal-overlay") && e.target.classList.contains("active")) {
    closeModal(e.target.id);
  }
});

// Generic Confirmation Dialog
function confirmAction({ title, message, confirmText = "Confirm", isDanger = false, onConfirm }) {
  let modal = document.getElementById("genericConfirmModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "genericConfirmModal";
    modal.className = "modal-overlay";
    modal.innerHTML = `
      <div class="modal-box" style="max-width: 420px;">
        <div class="modal-header">
          <h3 class="modal-title" id="confirmDialogTitle">Confirm Action</h3>
          <button class="btn-icon" onclick="closeModal('genericConfirmModal')">&times;</button>
        </div>
        <div class="modal-body confirm-dialog-content">
          <div class="confirm-dialog-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </div>
          <h4 id="confirmDialogHeading" class="confirm-dialog-title"></h4>
          <p id="confirmDialogMsg" class="confirm-dialog-desc"></p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary btn-sm" onclick="closeModal('genericConfirmModal')">Cancel</button>
          <button id="confirmDialogBtn" class="btn btn-primary btn-sm">Confirm</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  document.getElementById("confirmDialogHeading").textContent = title;
  document.getElementById("confirmDialogMsg").textContent = message;
  const btn = document.getElementById("confirmDialogBtn");
  btn.textContent = confirmText;
  btn.className = isDanger ? "btn btn-danger btn-sm" : "btn btn-primary btn-sm";

  btn.onclick = () => {
    closeModal("genericConfirmModal");
    if (typeof onConfirm === "function") onConfirm();
  };

  openModal("genericConfirmModal");
}

// Utility: HTML Escaping
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Form Validation Helper
function validateForm(formElement) {
  let isValid = true;
  const requiredInputs = formElement.querySelectorAll("[required]");

  requiredInputs.forEach(input => {
    const group = input.closest(".form-group");
    if (!input.value.trim()) {
      isValid = false;
      if (group) group.classList.add("has-error");
    } else {
      if (group) group.classList.remove("has-error");
    }
  });

  return isValid;
}

// Update current dynamic date on header
function updateHeaderDate() {
  const dateEl = document.getElementById("currentDateDisplay");
  if (dateEl) {
    const now = new Date();
    const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
    dateEl.textContent = now.toLocaleDateString("en-US", options);
  }
}

// Document Ready Bootstrap
document.addEventListener("DOMContentLoaded", () => {
  applyAccessibilityPreferences();
  updateHeaderDate();
  initNetworkMonitoring();

  // Close modals when clicking backdrop
  document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) {
        overlay.classList.remove("active");
        document.body.style.overflow = "";
      }
    });
  });

  // Global Escape key handler
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-overlay.active").forEach(m => {
        m.classList.remove("active");
      });
      document.body.style.overflow = "";
    }
  });
});

// Network Connectivity Monitoring & Offline Graceful Degradation
function initNetworkMonitoring() {
  function updateOnlineStatus(isOnline) {
    let banner = document.getElementById("offlineStatusBanner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "offlineStatusBanner";
      banner.className = "offline-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      banner.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 1l22 22"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.56 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>
        <span data-i18n="offline.banner">You are currently offline. Locally stored records remain accessible. Cloud AI assistance and remote recognition require an active internet connection.</span>
      `;
      document.body.prepend(banner);
    }

    if (!isOnline) {
      banner.style.display = "flex";
      if (typeof I18n !== "undefined" && I18n.translatePage) {
        I18n.translatePage();
      }
    } else {
      banner.style.display = "none";
    }
  }

  window.addEventListener("online", () => {
    updateOnlineStatus(true);
    showToast("Internet connection restored. Synchronizing records...", "success");
  });

  window.addEventListener("offline", () => {
    updateOnlineStatus(false);
    showToast("Offline mode active: Local records available, cloud AI paused.", "warning", 5000);
  });

  // Initial check
  if (typeof navigator.onLine === "boolean" && !navigator.onLine) {
    updateOnlineStatus(false);
  }
}
