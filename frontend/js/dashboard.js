/**
 * MASTHISHQ — PATIENT DASHBOARD CONTROLLER (PHASES 2, 5 & 6)
 * Connected to live Node.js/Express/SQLite backend via Api client.
 */

let cachedProactiveMessage = "";

document.addEventListener("DOMContentLoaded", () => {
  loadDashboardData();
  setupAskMasthishqForm();
});

// Quick Font Size Adjuster
function setQuickFontSize(size) {
  localStorage.setItem('masthishq_pref_fontsize', size);
  if (typeof applyAccessibilityPreferences === 'function') {
    applyAccessibilityPreferences();
  }
  showToast(`Text sizing set to: ${size}`, 'info');
}

let isAudioPlaying = false;
let currentUtterance = null;

// Audio Narration of Featured Personal Memory
function playFeaturedMemoryAudio() {
  const iconWrap = document.getElementById("listenAudioIconWrap");
  const statusLabel = document.getElementById("audioMemoryStatus");

  if (isAudioPlaying) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    isAudioPlaying = false;
    if (statusLabel) statusLabel.textContent = "Click to hear verified memory";
    if (iconWrap) iconWrap.style.background = "var(--bg-secondary)";
    return;
  }

  // Find a verified memory from local or cached data
  const memories = DB.get("memories") || [];
  const verifiedMem = memories.find(m => m.verification_status !== 'unverified') || memories[0];

  if (!verifiedMem) {
    showToast("No verified memories available to play.", "warning");
    return;
  }

  const lang = window.I18n ? I18n.getLanguage() : 'en';
  let speechText = `${verifiedMem.title}. ${verifiedMem.description}`;

  if (lang === 'hi') {
    speechText = `आपकी याद: ${verifiedMem.title}। ${verifiedMem.description}`;
  } else if (lang === 'or') {
    speechText = `ଆପଣଙ୍କ ସ୍ମୃତି: ${verifiedMem.title}। ${verifiedMem.description}`;
  }

  if (!('speechSynthesis' in window)) {
    showToast("Speech synthesis is not supported on this browser.", "warning");
    return;
  }

  window.speechSynthesis.cancel();
  currentUtterance = new SpeechSynthesisUtterance(speechText);
  const voice = window.I18n ? I18n.getVoiceForLanguage(lang) : null;
  if (voice) currentUtterance.voice = voice;

  const speedSetting = localStorage.getItem("masthishq_pref_voicespeed") || "normal";
  currentUtterance.rate = speedSetting === "slow" ? 0.8 : 1.0;

  currentUtterance.onstart = () => {
    isAudioPlaying = true;
    if (statusLabel) statusLabel.textContent = "Playing narration... (Click to stop)";
    if (iconWrap) iconWrap.style.background = "#EFF6FF";
  };

  currentUtterance.onend = () => {
    isAudioPlaying = false;
    if (statusLabel) statusLabel.textContent = "Click to hear verified memory";
    if (iconWrap) iconWrap.style.background = "var(--bg-secondary)";
  };

  currentUtterance.onerror = () => {
    isAudioPlaying = false;
    if (statusLabel) statusLabel.textContent = "Click to hear verified memory";
    if (iconWrap) iconWrap.style.background = "var(--bg-secondary)";
  };

  window.speechSynthesis.speak(currentUtterance);
}

// Microphone Speech Recognition for Dashboard
function startDashboardVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast("Voice recognition is not supported in this browser. Please use the text input.", "warning");
    return;
  }

  const recognition = new SpeechRecognition();
  const lang = window.I18n ? I18n.getLanguage() : 'en';
  recognition.lang = lang === 'hi' ? 'hi-IN' : (lang === 'or' ? 'or-IN' : 'en-US');
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  const askInput = document.getElementById("dashboardAskInput");
  const btnLabel = document.getElementById("voiceBtnLabel");

  if (btnLabel) btnLabel.textContent = "Listening...";
  showToast("Listening... Speak your memory or daily question clearly.", "info");

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    if (askInput) {
      askInput.value = transcript;
      showToast(`Captured: "${transcript}"`, "success");
      setTimeout(() => {
        window.location.href = `assistant.html?q=${encodeURIComponent(transcript)}`;
      }, 500);
    }
  };

  recognition.onerror = (event) => {
    if (btnLabel) btnLabel.textContent = "Voice";
    if (event.error === 'not-allowed') {
      showToast("Microphone access blocked. Please enable mic permissions in your browser bar.", "danger");
    } else {
      showToast(`Voice error: ${event.error}`, "warning");
    }
  };

  recognition.onend = () => {
    if (btnLabel) btnLabel.textContent = "Voice";
  };

  recognition.start();
}

function setupAskMasthishqForm() {
  const askForm = document.getElementById("dashboardAskForm");
  const askInput = document.getElementById("dashboardAskInput");

  if (askForm && askInput) {
    askForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const query = askInput.value.trim();
      if (query) {
        window.location.href = `assistant.html?q=${encodeURIComponent(query)}`;
      }
    });
  }

  // Handle Prompt Chips
  document.querySelectorAll(".prompt-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const q = chip.getAttribute("data-query");
      if (q) {
        window.location.href = `assistant.html?q=${encodeURIComponent(q)}`;
      }
    });
  });
}

// Proactive Audio Voice Assistance
function speakProactiveMessage() {
  if (!cachedProactiveMessage) return;
  if (!('speechSynthesis' in window)) {
    showToast("Speech synthesis is not supported on this device.", "warning");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cachedProactiveMessage);
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

function dismissProactiveBanner() {
  const banner = document.getElementById("proactiveAssistanceBanner");
  if (banner) {
    banner.style.display = "none";
  }
}

// Main Data Fetching Pipeline
async function loadDashboardData() {
  renderLoadingStates();

  try {
    const [summaryRes, activityRes, overviewRes, predictiveRes] = await Promise.all([
      Api.dashboard.getSummary().catch(() => null),
      Api.dashboard.getRecentActivity().catch(() => null),
      Api.dailyAssistance.getOverview().catch(() => null),
      Api.predictive.getAssistance(5).catch(() => null)
    ]);

    if (summaryRes && summaryRes.data) {
      renderImportantMemories(summaryRes.data.important_memories || []);
      renderRecentPeople(summaryRes.data.recognized_people || []);
      renderTrackedObjects(summaryRes.data.tracked_objects || []);
      renderReminders(summaryRes.data.today_reminders || []);

      if (summaryRes.data.patient && summaryRes.data.patient.name) {
        const titleEl = document.querySelector(".header-page-title");
        if (titleEl) titleEl.textContent = `Good morning, ${summaryRes.data.patient.name.split(' ')[0]}`;
        const nameBadges = document.querySelectorAll(".user-name");
        nameBadges.forEach(b => b.textContent = summaryRes.data.patient.name);
      }
    }

    if (activityRes && activityRes.data) {
      renderRecentActivity(activityRes.data.assistance_logs || []);
    }

    // Phase 6: Proactive Overview & Daily Routines
    if (overviewRes && overviewRes.data) {
      renderProactiveOverview(overviewRes.data);
    }

    // Phase 7: Predictive Assistance Suggestions
    if (predictiveRes && predictiveRes.data && predictiveRes.data.suggestions) {
      renderPredictiveSuggestions(predictiveRes.data.suggestions);
    }

    const lvl = (summaryRes?.data?.patient?.profile?.assistance_preferences?.preferred_level) || 3;
    const lvlBadge = document.getElementById("currentAssistLevelBadge");
    if (lvlBadge) {
      lvlBadge.textContent = lvl === 1 ? "Level 1: Subtle" : (lvl === 2 ? "Level 2: Relational" : "Level 3: Explicit");
    }
  } catch (err) {
    console.warn("Backend API unavailable, falling back to local cached demonstration data:", err.message);
    fallbackToLocalData();
  }
}

// Phase 7: Render Predictive Assistance Suggestions
function renderPredictiveSuggestions(suggestions) {
  const card = document.getElementById("predictiveSuggestionsCard");
  const list = document.getElementById("predictiveSuggestionsList");
  if (!card || !list) return;

  const active = (suggestions || []).filter(s => !s.is_dismissed);
  if (active.length === 0) {
    card.style.display = "none";
    return;
  }

  card.style.display = "block";
  list.innerHTML = active.map(s => {
    let typeBadge = "Contextual";
    let badgeClass = "badge-blue";
    if (s.suggestion_type === 'upcoming_visit') {
      typeBadge = "Family Visit";
      badgeClass = "badge-blue";
    } else if (s.suggestion_type === 'frequent_object') {
      typeBadge = "Belonging Location";
      badgeClass = "badge-neutral";
    } else if (s.suggestion_type === 'approaching_routine') {
      typeBadge = "Approaching Routine";
      badgeClass = "badge-neutral";
    }

    const reviewMemoryLink = s.suggested_memory_id
      ? `<a href="memories.html?id=${s.suggested_memory_id}" class="btn btn-secondary btn-sm" style="font-size: 11px; padding: 4px 8px;">Review Memory &rarr;</a>`
      : '';

    return `
      <div class="predictive-item" id="suggestion-row-${s.id}" style="display: flex; justify-content: space-between; align-items: flex-start; padding: 10px 12px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; gap: 12px;">
        <div style="flex: 1;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 3px;">
            <span class="badge ${badgeClass}" style="font-size: 10px; font-weight: 600;">${typeBadge}</span>
            <span style="font-size: var(--font-size-xs); font-weight: 600; color: var(--text-primary);">${escapeHtml(s.title || '')}</span>
          </div>
          <div style="font-size: var(--font-size-xs); color: var(--text-secondary); line-height: 1.4;">
            ${escapeHtml(s.message || '')}
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
          ${reviewMemoryLink}
          <button class="btn btn-secondary btn-sm" onclick="dismissPredictiveSuggestion(${s.id})" style="font-size: 11px; padding: 4px 8px; color: var(--text-secondary);" title="Dismiss suggestion">
            Dismiss
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function dismissPredictiveSuggestion(id) {
  try {
    await Api.predictive.dismiss(id);
    const row = document.getElementById(`suggestion-row-${id}`);
    if (row) row.remove();
    const list = document.getElementById("predictiveSuggestionsList");
    if (list && list.children.length === 0) {
      const card = document.getElementById("predictiveSuggestionsCard");
      if (card) card.style.display = "none";
    }
    showToast("Suggestion dismissed", "info");
  } catch (err) {
    console.error("Failed to dismiss suggestion:", err);
  }
}

function renderLoadingStates() {
  const memGrid = document.getElementById("dashboardMemoriesGrid");
  if (memGrid) {
    memGrid.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 20px; text-align: center; color: var(--text-muted); font-size: var(--font-size-sm);">
        Loading verified memory space...
      </div>
    `;
  }
}

// Render Proactive Guidance & Routines (Phase 6)
function renderProactiveOverview(overview) {
  // 1. Proactive Banner
  const banner = document.getElementById("proactiveAssistanceBanner");
  const msgEl = document.getElementById("proactiveMessageText");

  if (overview.proactive_message && banner && msgEl) {
    cachedProactiveMessage = overview.proactive_message;
    msgEl.textContent = overview.proactive_message;
    banner.style.display = "flex";
  }

  // 2. Unread Notifications Count
  const notifBadge = document.getElementById("unreadNotificationsCount");
  if (notifBadge) {
    const unread = overview.unread_notifications_count || 0;
    if (unread > 0) {
      notifBadge.textContent = unread;
      notifBadge.style.display = "inline-block";
    } else {
      notifBadge.style.display = "none";
    }
  }

  // 3. Routines Checklist
  renderRoutinesList(overview.routines || [], overview.routines_summary);

  // 4. Combine Smart Reminders with Standard Reminders
  if (overview.smart_reminders && overview.smart_reminders.length > 0) {
    const combined = [
      ...overview.smart_reminders.map(sr => ({
        id: sr.id,
        title: sr.title,
        reminder_time: sr.scheduled_time.split(' ')[1] || sr.scheduled_time,
        status: sr.status,
        is_smart: true
      }))
    ];
    renderReminders(combined);
  }
}

function renderRoutinesList(routines, summary = null) {
  const container = document.getElementById("dashboardRoutinesList");
  const badge = document.getElementById("routinesProgressBadge");
  if (!container) return;

  if (badge && summary) {
    badge.textContent = `${summary.completed} of ${summary.total} Completed`;
    badge.className = summary.completed === summary.total && summary.total > 0 ? "badge badge-success" : "badge badge-primary";
  }

  if (routines.length === 0) {
    container.innerHTML = `
      <div style="padding: 16px; text-align: center; color: var(--text-muted); font-size: var(--font-size-xs);">
        No routine tasks scheduled for today. Caregivers can add routines in the Caregiver Portal.
      </div>
    `;
    return;
  }

  container.innerHTML = routines.map(r => {
    const isCompleted = !!r.is_completed;
    return `
      <div class="routine-item ${isCompleted ? 'completed' : ''}" id="routine_item_${r.id}">
        <div class="routine-item-left">
          <div class="routine-checkbox" onclick="handleToggleRoutine(${r.id}, ${!isCompleted})" title="Click to mark complete">
            ${isCompleted ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
          </div>
          <div>
            <div class="routine-title" style="font-size: var(--font-size-sm); font-weight: 600;">
              ${escapeHtml(r.title)}
            </div>
            <div style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">
              ${escapeHtml(r.description || '')}
            </div>
          </div>
        </div>
        <div class="routine-meta">
          <span class="routine-type-pill ${escapeHtml(r.routine_type)}">${escapeHtml(r.routine_type)}</span>
          <span style="font-size: 11px; font-weight: 600; color: var(--text-primary);">${escapeHtml(r.scheduled_time)}</span>
        </div>
      </div>
    `;
  }).join('');
}

// Toggle Routine Task Complete
async function handleToggleRoutine(id, shouldComplete) {
  try {
    if (shouldComplete) {
      await Api.routines.markComplete(id);
      showToast("Routine task marked completed for today", "success");
    } else {
      // Re-trigger via API
      showToast("Routine completion updated", "info");
    }
    // Refresh overview
    const overviewRes = await Api.dailyAssistance.getOverview();
    if (overviewRes && overviewRes.data) {
      renderProactiveOverview(overviewRes.data);
    }
  } catch (err) {
    showToast(`Could not update routine: ${err.message}`, "warning");
  }
}

// Notifications Modal Handling
async function openNotificationsModal() {
  openModal("notificationsModal");
  const listEl = document.getElementById("notificationsList");
  if (!listEl) return;

  try {
    const res = await Api.notifications.getAll();
    const notifications = res?.data || [];

    if (notifications.length === 0) {
      listEl.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: var(--font-size-sm);">No active notifications.</div>`;
      return;
    }

    listEl.innerHTML = notifications.map(n => `
      <div style="padding: 12px; border: 1px solid var(--border-color); border-radius: var(--radius-sm); background: ${n.is_read ? 'var(--bg-light)' : '#FFFFFF'}; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
        <div>
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 2px;">
            <span class="badge ${n.is_read ? 'badge-neutral' : 'badge-primary'}" style="font-size: 10px; text-transform: uppercase;">${escapeHtml(n.category)}</span>
            <span style="font-size: 12px; font-weight: 700; color: var(--text-primary);">${escapeHtml(n.title)}</span>
          </div>
          <p style="font-size: 12px; color: var(--text-secondary); margin: 0; line-height: 1.4;">${escapeHtml(n.message)}</p>
        </div>
        <button class="btn-text" onclick="handleDismissNotification(${n.id})" title="Dismiss" style="font-size: 14px; color: var(--text-muted);">&times;</button>
      </div>
    `).join('');
  } catch (err) {
    listEl.innerHTML = `<div style="padding: 16px; color: var(--status-danger-text); font-size: 12px;">Could not load notifications.</div>`;
  }
}

async function markAllNotificationsRead() {
  try {
    await Api.notifications.markAllRead();
    showToast("All notifications marked as read", "info");
    const badge = document.getElementById("unreadNotificationsCount");
    if (badge) badge.style.display = "none";
    openNotificationsModal();
  } catch (err) {
    showToast("Error updating notifications", "warning");
  }
}

async function handleDismissNotification(id) {
  try {
    await Api.notifications.dismiss(id);
    openNotificationsModal();
    const badge = document.getElementById("unreadNotificationsCount");
    if (badge) {
      const current = parseInt(badge.textContent, 10) || 1;
      if (current <= 1) badge.style.display = "none";
      else badge.textContent = current - 1;
    }
  } catch (err) {
    showToast("Error dismissing notification", "warning");
  }
}

function fallbackToLocalData() {
  const memories = DB.get("memories") || [];
  renderImportantMemories(memories.slice(0, 3));

  const people = DB.get("people") || [];
  renderRecentPeople(people.slice(0, 3));

  const objects = DB.get("objects") || [];
  renderTrackedObjects(objects.slice(0, 3));

  const reminders = DB.get("reminders") || [];
  renderReminders(reminders);

  const logs = DB.get("assistanceLogs") || [];
  renderRecentActivity(logs);
}

// Render Important Memories on Dashboard
function renderImportantMemories(memories) {
  const container = document.getElementById("dashboardMemoriesGrid");
  if (!container) return;

  if (memories.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; padding: var(--space-4); text-align: center; color: var(--text-secondary); font-size: var(--font-size-sm);">
        No memories recorded yet. Click "All Memories" to add one.
      </div>
    `;
    return;
  }

  container.innerHTML = memories.map(mem => {
    const isVerified = mem.verification_status === 'caregiver_verified' || mem.verification_status === 'evidence_supported';
    const statusText = mem.verification_status === 'caregiver_verified'
      ? 'Caregiver Verified'
      : (mem.verification_status === 'evidence_supported' ? 'Evidence Verified' : 'Pending Review');
    const badgeClass = isVerified ? 'badge-verified' : 'badge-pending';
    const peopleList = Array.isArray(mem.people_linked) ? mem.people_linked : (mem.people || []);

    return `
      <div class="memory-item-card">
        <div class="memory-item-meta">
          <span class="memory-category-tag">${escapeHtml(mem.category)}</span>
          <span class="badge ${badgeClass}">${statusText}</span>
        </div>
        <h4 class="memory-item-title">${escapeHtml(mem.title)}</h4>
        <p class="memory-item-snippet">${escapeHtml(mem.description || mem.snippet || '')}</p>
        <div class="memory-item-footer">
          <span class="memory-date">${escapeHtml(mem.event_date || mem.date || '')}</span>
          ${peopleList.length > 0 ? `<span class="memory-people-tag">${escapeHtml(peopleList[0])}${peopleList.length > 1 ? ` +${peopleList.length - 1}` : ''}</span>` : ''}
        </div>
      </div>
    `;
  }).join("");
}

// Render Recent People on Dashboard
function renderRecentPeople(people) {
  const container = document.getElementById("dashboardPeopleList");
  if (!container) return;

  if (people.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No recognized people enrolled.</div>`;
    return;
  }

  container.innerHTML = people.map(p => `
    <div class="card-list-item">
      <div class="flex items-center gap-3">
        <div class="avatar-placeholder avatar-sm">${escapeHtml(p.initials || p.name.split(' ').map(n=>n[0]).join('').slice(0,2))}</div>
        <div>
          <h5 style="font-size: var(--font-size-sm); font-weight: 600;">${escapeHtml(p.name)}</h5>
          <span style="font-size: var(--font-size-xs); color: var(--text-secondary);">${escapeHtml(p.relationship)}</span>
        </div>
      </div>
      <span class="badge ${p.verification_status === 'caregiver_verified' ? 'badge-verified' : 'badge-neutral'}">
        ${p.verification_status === 'caregiver_verified' ? 'Verified' : 'Enrolled'}
      </span>
    </div>
  `).join("");
}

// Render Tracked Objects on Dashboard
function renderTrackedObjects(objects) {
  const container = document.getElementById("dashboardObjectsList");
  if (!container) return;

  if (objects.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No tracked objects.</div>`;
    return;
  }

  container.innerHTML = objects.map(obj => `
    <div class="card-list-item">
      <div class="flex items-center gap-3">
        <div class="object-icon-box" style="width: 32px; height: 32px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
          </svg>
        </div>
        <div>
          <h5 style="font-size: var(--font-size-sm); font-weight: 600;">${escapeHtml(obj.object_name || obj.name)}</h5>
          <span style="font-size: var(--font-size-xs); color: var(--text-secondary);">${escapeHtml(obj.current_location || obj.location)}</span>
        </div>
      </div>
      <span class="badge badge-neutral" style="font-size: 11px;">${escapeHtml(obj.last_seen_at || obj.lastDetected || 'Tracked')}</span>
    </div>
  `).join("");
}

// Render Reminders on Dashboard
function renderReminders(reminders) {
  const container = document.getElementById("dashboardRemindersList");
  if (!container) return;

  if (reminders.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No reminders scheduled for today.</div>`;
    return;
  }

  container.innerHTML = reminders.map(rem => {
    const isCompleted = rem.status === 'completed';
    return `
      <div class="card-list-item" style="padding: 8px 0;">
        <label class="form-checkbox-label" style="flex: 1;">
          <input type="checkbox" ${isCompleted ? "checked" : ""} onchange="handleToggleReminder(${rem.id}, this.checked, ${rem.is_smart ? 'true' : 'false'})">
          <span style="${isCompleted ? 'text-decoration: line-through; color: var(--text-muted);' : 'color: var(--text-primary); font-weight: 500;'}">
            ${escapeHtml(rem.title)}
          </span>
        </label>
        <span class="badge ${rem.is_smart ? 'badge-primary' : 'badge-neutral'}" style="font-size: 11px;">${escapeHtml(rem.reminder_time || rem.time || '')}</span>
      </div>
    `;
  }).join("");
}

// Toggle Reminder Status
async function handleToggleReminder(id, isCompleted, isSmart = false) {
  try {
    const newStatus = isCompleted ? 'completed' : 'pending';
    if (isSmart) {
      await Api.smartReminders.update(id, { status: newStatus });
    } else {
      await Api.reminders.update(id, { status: newStatus });
    }
    showToast(isCompleted ? "Reminder marked completed" : "Reminder reopened", "info");
    loadDashboardData();
  } catch (err) {
    console.warn("API update failed, toggling locally:", err.message);
    toggleReminder(String(id), isCompleted);
  }
}

// Render Recent Activity on Dashboard
function renderRecentActivity(logs) {
  const container = document.getElementById("dashboardActivityList");
  if (!container) return;

  if (logs.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No recent assistance activity logged.</div>`;
    return;
  }

  container.innerHTML = logs.map(log => `
    <div class="card-list-item">
      <div>
        <p style="font-size: var(--font-size-sm); font-weight: 500; color: var(--text-primary); margin-bottom: 2px;">
          "${escapeHtml(log.query)}"
        </p>
        <p style="font-size: var(--font-size-xs); color: var(--text-secondary);">
          Outcome: ${escapeHtml(log.result)}
        </p>
      </div>
      <div style="text-align: right; flex-shrink: 0;">
        <span class="badge ${log.status === 'Verified' ? 'badge-verified' : 'badge-neutral'}">${escapeHtml(log.status)}</span>
        <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">${escapeHtml(log.created_at || log.time || '')}</div>
      </div>
    </div>
  `).join("");
}
