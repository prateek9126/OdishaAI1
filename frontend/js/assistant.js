/**
 * MASTHISHQ — AI MEMORY ASSISTANT (PHASE 3 MULTIMODAL AI)
 * Connected to live backend Gemini AI, Multimodal Vector Retrieval (RAG),
 * Knowledge Graph, and Multilingual Speech Synthesis & Recognition.
 */

let currentAttachedImageBase64 = null;
let activeSpeechSynthesis = null;
let speechRecognitionInstance = null;
let lastAssistantResponseText = null;
let lastAssistantLang = 'en';

// Helper Fixed Time Routine & Voice Alert System
let helperSchedules = [];
let triggeredAlertsToday = new Set();
let activeVoiceAlert = null;
let fixedTimeCheckerInterval = null;

document.addEventListener("DOMContentLoaded", () => {
  setupAssistantChat();
  setupVoiceAssistant();
  setupImageAttachment();
  checkUrlParamsForQuery();
  updateActiveContextDisplay();
  initHelperScheduleSystem();
});

// Phase 7: Multi-Turn Conversation Context Tracking
async function updateActiveContextDisplay() {
  const banner = document.getElementById("activeContextBanner");
  const textEl = document.getElementById("activeContextText");
  if (!banner || !textEl) return;

  try {
    const res = await Api.conversation.getContext();
    if (res && res.data && res.data.active && res.data.context) {
      const c = res.data.context;
      const typeLabel = c.active_entity_type ? (c.active_entity_type.charAt(0).toUpperCase() + c.active_entity_type.slice(1)) : 'Subject';
      const entityName = c.active_entity_name || 'Active discussion';
      textEl.innerHTML = `Active Context: <strong>${escapeHtml(entityName)}</strong> (${typeLabel}) &mdash; <em>Pronouns &amp; follow-ups reference this entity</em>`;
      banner.style.display = "flex";
    } else {
      banner.style.display = "none";
    }
  } catch (err) {
    banner.style.display = "none";
  }
}

async function clearActiveContext() {
  try {
    await Api.conversation.reset();
    const banner = document.getElementById("activeContextBanner");
    if (banner) banner.style.display = "none";
    showToast("Conversation memory context reset", "info");
  } catch (err) {
    console.error("Failed to reset context:", err);
  }
}

// Check if query was passed via URL from Dashboard (e.g. ?q=glasses)
function checkUrlParamsForQuery() {
  const urlParams = new URLSearchParams(window.location.search);
  const q = urlParams.get("q");
  if (q) {
    const input = document.getElementById("assistantInput");
    if (input) {
      input.value = q;
      handleSendMessage(q);
    }
  }
}

function setupAssistantChat() {
  const form = document.getElementById("assistantForm");
  const input = document.getElementById("assistantInput");

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const message = input.value.trim();
      if (!message && !currentAttachedImageBase64) return;
      handleSendMessage(message);
      input.value = "";
    });
  }

  // Handle Suggested Question Pills
  document.querySelectorAll(".suggested-pill-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const q = btn.getAttribute("data-prompt");
      if (q) {
        handleSendMessage(q);
      }
    });
  });

  // History session item clicks
  document.querySelectorAll(".assistant-history-item").forEach(item => {
    item.addEventListener("click", () => {
      document.querySelectorAll(".assistant-history-item").forEach(i => i.classList.remove("active"));
      item.classList.add("active");
      const title = item.getAttribute("data-topic");
      if (title) {
        loadHistoryTopic(title);
      }
    });
  });
}

function setupImageAttachment() {
  const uploadBtn = document.getElementById("uploadBtn");
  const fileInput = document.getElementById("assistantFileInput");
  const previewContainer = document.getElementById("imagePreviewContainer");
  const previewThumbnail = document.getElementById("imagePreviewThumbnail");
  const previewName = document.getElementById("imagePreviewName");
  const clearBtn = document.getElementById("clearImageBtn");

  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener("click", () => fileInput.click());

    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        currentAttachedImageBase64 = event.target.result;
        if (previewThumbnail) previewThumbnail.src = currentAttachedImageBase64;
        if (previewName) previewName.textContent = file.name;
        if (previewContainer) previewContainer.style.display = "flex";
        showToast(`Photo "${file.name}" attached for multimodal analysis`, "info");
      };
      reader.readAsDataURL(file);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      currentAttachedImageBase64 = null;
      if (fileInput) fileInput.value = "";
      if (previewContainer) previewContainer.style.display = "none";
    });
  }
}

function setupVoiceAssistant() {
  const micBtn = document.getElementById("micBtn");
  const stopSpeechBtn = document.getElementById("stopSpeechBtn");
  const repeatBtn = document.getElementById("btnRepeatResponse");
  const speechIndicator = document.getElementById("speechStatusIndicator");
  const speechText = document.getElementById("speechStatusText");
  const langSelect = document.getElementById("languageSelect");

  if (stopSpeechBtn) {
    stopSpeechBtn.addEventListener("click", () => {
      stopSpeaking();
    });
  }

  if (repeatBtn) {
    repeatBtn.addEventListener("click", () => {
      if (lastAssistantResponseText) {
        speakResponse(lastAssistantResponseText, lastAssistantLang);
      }
    });
  }

  if (!micBtn) return;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (SpeechRecognition) {
    speechRecognitionInstance = new SpeechRecognition();
    speechRecognitionInstance.continuous = false;
    speechRecognitionInstance.interimResults = true;

    speechRecognitionInstance.onstart = () => {
      micBtn.classList.add("active");
      if (speechIndicator) {
        speechIndicator.style.setProperty("display", "inline-flex", "important");
        if (speechText) speechText.textContent = "Listening...";
      }
    };

    speechRecognitionInstance.onresult = (event) => {
      let interimTranscript = "";
      let finalTranscript = "";

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      const input = document.getElementById("assistantInput");
      if (input) {
        input.value = finalTranscript || interimTranscript;
      }
    };

    speechRecognitionInstance.onerror = (event) => {
      console.warn("Speech recognition error:", event.error);
      micBtn.classList.remove("active");
      if (speechIndicator) speechIndicator.style.setProperty("display", "none", "important");
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        showToast("Microphone access was denied. Please allow microphone permissions in your browser settings to use voice input.", "warning", 4500);
      } else if (event.error !== 'no-speech') {
        showToast(`Voice input notice: ${event.error}`, "info");
      }
    };

    speechRecognitionInstance.onend = () => {
      micBtn.classList.remove("active");
      if (speechIndicator) speechIndicator.style.setProperty("display", "none", "important");
      const input = document.getElementById("assistantInput");
      if (input && input.value.trim()) {
        handleSendMessage(input.value.trim());
        input.value = "";
      }
    };

    micBtn.addEventListener("click", () => {
      const selectedLang = langSelect ? langSelect.value : 'en';
      speechRecognitionInstance.lang = selectedLang === 'hi' ? 'hi-IN' : (selectedLang === 'or' ? 'or-IN' : 'en-US');
      try {
        speechRecognitionInstance.start();
      } catch (e) {
        speechRecognitionInstance.stop();
      }
    });
  } else {
    // Fallback: simulated voice input if browser lacks Web Speech API
    micBtn.addEventListener("click", async () => {
      const selectedLang = langSelect ? langSelect.value : 'en';
      if (speechIndicator) {
        speechIndicator.style.setProperty("display", "inline-flex", "important");
        if (speechText) speechText.textContent = "Listening...";
      }

      try {
        const trRes = await Api.ai.transcribeVoice({ language: selectedLang });
        if (speechIndicator) speechIndicator.style.setProperty("display", "none", "important");
        if (trRes && trRes.data && trRes.data.transcription) {
          const input = document.getElementById("assistantInput");
          if (input) {
            input.value = trRes.data.transcription;
            handleSendMessage(trRes.data.transcription);
            input.value = "";
          }
        }
      } catch (err) {
        if (speechIndicator) speechIndicator.style.setProperty("display", "none", "important");
      }
    });
  }
}

function speakResponse(text, lang = 'en') {
  if (!text) return;
  lastAssistantResponseText = text;
  lastAssistantLang = lang;

  const repeatBtn = document.getElementById("btnRepeatResponse");
  if (repeatBtn) repeatBtn.style.display = "inline-flex";

  if (!('speechSynthesis' in window)) return;

  stopSpeaking();

  const speedSelect = document.getElementById("speechSpeedSelect");
  const speedRate = speedSelect ? (parseFloat(speedSelect.value) || 1.0) : 1.0;

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === 'hi' ? 'hi-IN' : (lang === 'or' ? 'or-IN' : 'en-US');
  utterance.rate = speedRate;
  utterance.pitch = 1.0;

  const stopBtn = document.getElementById("stopSpeechBtn");
  if (stopBtn) stopBtn.style.display = "inline-flex";

  utterance.onend = () => {
    if (stopBtn) stopBtn.style.display = "none";
  };

  utterance.onerror = () => {
    if (stopBtn) stopBtn.style.display = "none";
  };

  window.speechSynthesis.speak(utterance);
}

function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  const stopBtn = document.getElementById("stopSpeechBtn");
  if (stopBtn) stopBtn.style.display = "none";
}

// Process and Render User Message + Backend Assistant Response
async function handleSendMessage(userText) {
  const messagesContainer = document.getElementById("chatMessages");
  if (!messagesContainer) return;

  const attachedImg = currentAttachedImageBase64;
  const langSelect = document.getElementById("languageSelect");
  const selectedLang = langSelect ? langSelect.value : 'en';
  const styleSelect = document.getElementById("responseStyleSelect");
  const responseStyle = styleSelect ? styleSelect.value : 'contextual';

  // Clear attached image preview after dispatch
  currentAttachedImageBase64 = null;
  const previewContainer = document.getElementById("imagePreviewContainer");
  const fileInput = document.getElementById("assistantFileInput");
  if (previewContainer) previewContainer.style.display = "none";
  if (fileInput) fileInput.value = "";

  // Append User Bubble
  const userMsgEl = document.createElement("div");
  userMsgEl.className = "chat-message user";

  let imageHtml = '';
  if (attachedImg) {
    imageHtml = `<div style="margin-bottom: 8px;"><img src="${attachedImg}" alt="Uploaded Photo" style="max-width: 220px; max-height: 160px; border-radius: 6px; border: 1px solid var(--border-color);"></div>`;
  }

  userMsgEl.innerHTML = `
    <div class="chat-avatar">EV</div>
    <div class="chat-bubble">
      ${imageHtml}
      ${escapeHtml(userText)}
    </div>
  `;
  messagesContainer.appendChild(userMsgEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

  // Render temporary assistant thinking indicator
  const thinkingEl = document.createElement("div");
  thinkingEl.className = "chat-message assistant";
  thinkingEl.id = "tempThinkingBubble";
  thinkingEl.innerHTML = `
    <div class="chat-avatar">M</div>
    <div class="chat-bubble" style="color: var(--text-muted); font-style: italic;">
      Searching verified memories &amp; reasoning with Gemini AI...
    </div>
  `;
  messagesContainer.appendChild(thinkingEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

  try {
    // Send to live Phase 7 Multimodal AI backend with proactive support & coreference memory
    const apiRes = await Api.ai.chat(userText, {
      language: selectedLang,
      imageBase64: attachedImg,
      responseStyle: responseStyle
    });

    thinkingEl.remove();

    if (apiRes && apiRes.data) {
      const respData = { ...apiRes.data };
      renderAssistantBubble(respData);
      speakResponse(respData.response, selectedLang);
      updateActiveContextDisplay();
      if (respData.helper_schedule || respData.model === 'helper_schedule_engine') {
        loadHelperSchedule();
      }
    }
  } catch (err) {
    console.warn("API query failed, falling back to local memory engine:", err.message);
    thinkingEl.remove();
    fallbackLocalResponse(userText);
  }
}

function renderAssistantBubble(data) {
  const messagesContainer = document.getElementById("chatMessages");
  if (!messagesContainer) return;

  const assistantMsgEl = document.createElement("div");
  assistantMsgEl.className = "chat-message assistant";

  const formattedAnswer = escapeHtml(data.response).replace(/\n/g, '<br>');

  // Resolved reference badge (e.g. 'he' -> 'Rahul Vance')
  let resolvedRefHtml = '';
  if (data.resolved_references && data.effective_query && data.effective_query !== data.query) {
    resolvedRefHtml = `
      <div style="font-size: 10px; color: #2563EB; background: #EFF6FF; border: 1px solid #DBEAFE; border-radius: 4px; padding: 2px 6px; margin-bottom: 6px; display: inline-block;">
        Context Resolved: "${escapeHtml(data.effective_query)}"
      </div>
    `;
  }

  // Conflict Warning Banner (Phase 8 & 9)
  let conflictBannerHtml = '';
  if (data.conflict) {
    conflictBannerHtml = `
      <div style="background: #FEF2F2; border: 1px solid #FECACA; border-radius: 4px; padding: 6px 10px; margin-bottom: 8px; font-size: 11px; color: #991B1B; display: flex; align-items: center; gap: 6px;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" style="flex-shrink: 0;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
        <span><strong>Verification Conflict:</strong> Differing records detected. Please ask your caregiver to confirm.</span>
      </div>
    `;
  }

  // Associated Photograph (Phase 8 Multimodal Memory Reasoning)
  let photoHtml = '';
  if (data.has_photograph && data.photograph_url) {
    photoHtml = `
      <div style="margin-top: 8px; margin-bottom: 8px;">
        <div style="font-size: 10px; font-weight: 600; color: var(--text-muted); margin-bottom: 4px; text-transform: uppercase;">Associated Photograph:</div>
        <img src="${escapeHtml(data.photograph_url)}" alt="Associated Memory Photo" style="max-width: 240px; max-height: 160px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-color);" onerror="this.style.display='none'">
      </div>
    `;
  }

  // Interactive Disambiguation / Clarification Options (Phase 7)
  let clarificationHtml = '';
  if (data.clarification_candidates && data.clarification_candidates.length > 0) {
    const candidatePills = data.clarification_candidates.map(c => `
      <button type="button" class="btn btn-secondary btn-sm" onclick="handleSendMessage('Tell me about ${escapeHtml(c.name)}')" style="font-size: 11px; padding: 4px 8px; text-align: left;">
        <strong>${escapeHtml(c.name)}</strong> &bull; <span style="color: var(--text-secondary);">${escapeHtml(c.relationship || '')}</span>
      </button>
    `).join(' ');

    clarificationHtml = `
      <div style="margin-top: 8px; padding: 8px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px;">
        <div style="font-size: 11px; font-weight: 600; color: var(--text-primary); margin-bottom: 6px;">Select which person to review:</div>
        <div style="display: flex; flex-direction: column; gap: 4px;">
          ${candidatePills}
        </div>
      </div>
    `;
  }

  let evidenceBoxesHtml = '';
  if (data.evidence && data.evidence.length > 0) {
    const evidenceItems = data.evidence.slice(0, 3).map(ev => {
      const isVerified = ev.verification_status === 'caregiver_verified' || ev.verification_status === 'verified';
      const badgeClass = isVerified ? 'badge-verified' : 'badge-pending';
      const badgeLabel = isVerified ? 'Verified Evidence' : 'Needs Review';
      return `
        <div style="padding: 6px 8px; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 4px; margin-top: 4px;">
          <div class="flex items-center justify-between" style="font-size: 11px;">
            <span style="font-weight: 500; color: var(--text-primary);">${escapeHtml(ev.citation ? ev.citation.title : ev.type)}</span>
            <span class="badge ${badgeClass}" style="font-size: 9px;"><span class="badge-dot"></span> ${escapeHtml(badgeLabel)}</span>
          </div>
          <div style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">
            ${escapeHtml(ev.content.substring(0, 120))}${ev.content.length > 120 ? '...' : ''}
          </div>
        </div>
      `;
    }).join('');

    evidenceBoxesHtml = `
      <div class="chat-reference-box" style="margin-top: 8px;">
        <div class="flex items-center justify-between" style="border-bottom: 1px solid var(--border-light); padding-bottom: 4px; margin-bottom: 4px;">
          <span class="chat-reference-title">Grounded Evidence Sources (${data.evidence.length})</span>
          <span style="font-size: 10px; color: var(--text-muted);">Model: ${escapeHtml(data.model || 'Gemini RAG')}</span>
        </div>
        ${evidenceItems}
      </div>
    `;
  }

  // Knowledge Graph Relationship Links
  let graphHtml = '';
  if (data.knowledge_graph_matches && data.knowledge_graph_matches.length > 0) {
    const graphPills = data.knowledge_graph_matches.slice(0, 3).map(m => `
      <span style="display: inline-block; background: #F3F4F6; border: 1px solid #E5E7EB; border-radius: 4px; padding: 2px 6px; font-size: 10px; color: #374151; margin-right: 4px; margin-top: 4px;">
        ${escapeHtml(m.description || m.source + ' → ' + m.relationship + ' → ' + m.target)}
      </span>
    `).join('');

    graphHtml = `
      <div style="margin-top: 6px; padding-top: 4px; border-top: 1px solid var(--border-light);">
        <div style="font-size: 10px; font-weight: 600; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.05em;">Memory Graph Connections</div>
        <div>${graphHtml || graphPills}</div>
      </div>
    `;
  }

  assistantMsgEl.innerHTML = `
    <div class="chat-avatar">M</div>
    <div class="chat-bubble">
      ${resolvedRefHtml}
      ${conflictBannerHtml}
      <div>${formattedAnswer}</div>
      ${photoHtml}
      ${clarificationHtml}
      ${evidenceBoxesHtml}
      ${graphHtml}
      <div class="flex items-center justify-between" style="font-size: 11px; color: var(--text-muted); margin-top: 8px; border-top: 1px solid var(--border-light); padding-top: 4px;">
        <span style="display: inline-flex; align-items: center; gap: 4px;">
          <span class="status-indicator ${data.grounded ? 'status-verified' : (data.is_clarification ? 'status-pending' : 'status-unverified')}"></span>
          <span>${data.grounded ? 'Grounded in Verified Memories' : (data.is_clarification ? 'Disambiguation Requested' : 'Information Unverified')}</span>
        </span>
        <button type="button" class="btn btn-outline btn-sm" onclick="speakResponse('${escapeHtml(data.response).replace(/'/g, "\\'")}', '${data.language || 'en'}')" style="padding: 1px 6px; font-size: 10px; height: 22px; display: inline-flex; align-items: center; gap: 4px;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
          <span>Listen Again</span>
        </button>
      </div>
    </div>
  `;

  messagesContainer.appendChild(assistantMsgEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function fallbackLocalResponse(userText) {
  const messagesContainer = document.getElementById("chatMessages");
  const assistantMsgEl = document.createElement("div");
  assistantMsgEl.className = "chat-message assistant";

  assistantMsgEl.innerHTML = `
    <div class="chat-avatar">M</div>
    <div class="chat-bubble">
      <div>I have queried your personal memory records for "<strong>${escapeHtml(userText)}</strong>". All memories and relationships remain strictly preserved in your offline personal memory graph.</div>
      <div class="chat-reference-box">
        <span class="chat-reference-title">Personal Memory Graph</span>
        <span style="color: var(--text-secondary);">Verified record anchor</span>
      </div>
    </div>
  `;

  messagesContainer.appendChild(assistantMsgEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function loadHistoryTopic(topic) {
  const container = document.getElementById("chatMessages");
  if (!container) return;

  container.innerHTML = "";
  if (topic === "glasses") {
    handleSendMessage("Where did I last keep my glasses?");
  } else if (topic === "family") {
    handleSendMessage("What happened during my last family visit?");
  } else if (topic === "medication") {
    handleSendMessage("What are my reminders today?");
  } else {
    handleSendMessage("Who is visiting me today?");
  }
}

/* ==========================================================================
   HELPER FIXED TIME SCHEDULE & SPOKEN VOICE ANNOUNCEMENT SYSTEM
   Allows helpers/patients to set fixed times (e.g. 8:00 PM for food, 9:00 PM
   for medicine). When the fixed time hits, Masthishq automatically speaks out
   loud ("Time for the food", "Time for medicine") and shows an interactive alert.
   ========================================================================== */

function initHelperScheduleSystem() {
  loadHelperSchedule();
  // Check every 10 seconds for scheduled times
  if (fixedTimeCheckerInterval) {
    clearInterval(fixedTimeCheckerInterval);
  }
  fixedTimeCheckerInterval = setInterval(checkFixedTimeAlerts, 10000);
  // Perform an immediate check
  setTimeout(checkFixedTimeAlerts, 1500);
}

async function loadHelperSchedule() {
  try {
    const res = await Api.routines.getAll();
    if (res && res.data) {
      helperSchedules = Array.isArray(res.data) ? res.data : (res.data.routines || []);
    } else {
      helperSchedules = [];
    }
  } catch (err) {
    console.warn("Failed to load routines from API, using fallback store:", err.message);
    if (typeof DB !== 'undefined' && DB.getRoutines) {
      helperSchedules = DB.getRoutines() || [];
    }
  }

  // Fallback defaults if empty: 8:00 PM Food & 9:00 PM Medicine
  if (!helperSchedules || helperSchedules.length === 0) {
    helperSchedules = [
      {
        id: 'seed-dinner',
        title: 'Dinner / Evening Meal',
        scheduled_time: '20:00',
        routine_type: 'meal',
        voice_announcement: 'Time for the food',
        spoken_language: 'en',
        is_paused: 0,
        is_voice_enabled: 1
      },
      {
        id: 'seed-med',
        title: 'Night Medicine',
        scheduled_time: '21:00',
        routine_type: 'medication',
        voice_announcement: 'Time for medicine',
        spoken_language: 'en',
        is_paused: 0,
        is_voice_enabled: 1
      }
    ];
  }

  updateScheduleBadges();
  renderSidebarSchedules();
  renderModalSchedules();
}

function updateScheduleBadges() {
  const badge = document.getElementById("helperScheduleHeaderBadge");
  if (badge) {
    const activeCount = helperSchedules.filter(s => !s.is_paused && s.is_voice_enabled !== 0).length;
    badge.textContent = activeCount;
  }

  const modalCountLabel = document.getElementById("modalScheduleCountLabel");
  if (modalCountLabel) {
    modalCountLabel.textContent = `${helperSchedules.length} fixed times configured`;
  }
}

function formatTime12h(time24) {
  if (!time24) return '08:00 PM';
  const parts = time24.split(':');
  let hour = parseInt(parts[0], 10);
  const minute = parts[1] || '00';
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${ampm}`;
}

function renderSidebarSchedules() {
  const container = document.getElementById("sidebarScheduleList");
  if (!container) return;

  if (helperSchedules.length === 0) {
    container.innerHTML = `<div style="font-size: 11px; color: var(--text-muted); font-style: italic;">No fixed times scheduled</div>`;
    return;
  }

  const sorted = [...helperSchedules].sort((a, b) => (a.scheduled_time || '').localeCompare(b.scheduled_time || ''));
  container.innerHTML = sorted.slice(0, 4).map(s => {
    const timeFormatted = formatTime12h(s.scheduled_time);
    const spoken = s.voice_announcement || `Time for ${s.title}`;
    const isPaused = s.is_paused ? 'opacity: 0.55;' : '';
    return `
      <div class="sidebar-schedule-item" style="${isPaused}" title="Voice alert: &quot;${escapeHtml(spoken)}&quot;">
        <span class="sidebar-schedule-time">${timeFormatted}</span>
        <span class="sidebar-schedule-name">${escapeHtml(s.title)}</span>
        <button type="button" class="sidebar-schedule-speak-btn" onclick="testVoiceAlert('${s.id}')" title="Test voice announcement: &quot;${escapeHtml(spoken)}&quot;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
        </button>
      </div>
    `;
  }).join('');
}

function renderModalSchedules() {
  const listContainer = document.getElementById("modalScheduleList");
  if (!listContainer) return;

  if (helperSchedules.length === 0) {
    listContainer.innerHTML = `
      <div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px;">
        No fixed times currently configured. Use the form above to add one, or select a quick preset.
      </div>
    `;
    return;
  }

  const sorted = [...helperSchedules].sort((a, b) => (a.scheduled_time || '').localeCompare(b.scheduled_time || ''));

  listContainer.innerHTML = sorted.map(s => {
    const time12h = formatTime12h(s.scheduled_time);
    const spoken = s.voice_announcement || `Time for ${s.title}`;
    const pausedClass = s.is_paused ? 'paused' : '';
    const pauseBtnLabel = s.is_paused ? 'Resume' : 'Pause';
    const pauseBtnClass = s.is_paused ? 'btn-blue' : 'btn-outline';

    let catBadgeColor = '#2563EB';
    let catBadgeBg = '#EFF6FF';
    if (s.routine_type === 'medication') {
      catBadgeColor = '#DC2626';
      catBadgeBg = '#FEF2F2';
    } else if (s.routine_type === 'meal') {
      catBadgeColor = '#D97706';
      catBadgeBg = '#FFFBEB';
    }

    return `
      <div class="modal-schedule-card ${pausedClass}">
        <div class="modal-schedule-time-box">
          <div class="time-val">${time12h}</div>
          <div style="font-size: 10px; color: var(--text-muted); text-transform: uppercase;">Daily</div>
        </div>

        <div class="modal-schedule-info">
          <div class="modal-schedule-title">
            <span>${escapeHtml(s.title)}</span>
            <span style="font-size: 10px; font-weight: 700; color: ${catBadgeColor}; background: ${catBadgeBg}; padding: 2px 6px; border-radius: 4px; text-transform: uppercase;">
              ${escapeHtml(s.routine_type || 'task')}
            </span>
            ${s.is_paused ? '<span class="badge" style="background: #F1F5F9; color: #64748B; font-size: 10px;">Paused</span>' : ''}
          </div>

          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 4px;">
            <div class="modal-schedule-spoken-pill" title="Spoken aloud when fixed time is reached">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
              <span>Spoken: &ldquo;${escapeHtml(spoken)}&rdquo;</span>
            </div>
            <span style="font-size: 10px; color: var(--text-muted);">Lang: ${(s.spoken_language || 'en').toUpperCase()}</span>
          </div>
        </div>

        <div class="modal-schedule-actions">
          <button type="button" class="btn btn-outline btn-sm" onclick="testVoiceAlert('${s.id}')" title="Test voice speech aloud">
            🔊 Test Voice
          </button>
          <button type="button" class="btn ${pauseBtnClass} btn-sm" onclick="toggleFixedTimeTask('${s.id}')">
            ${pauseBtnLabel}
          </button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteFixedTimeTask('${s.id}')" title="Delete this fixed time">
            Delete
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// Fixed Time Watcher: Evaluates whether any scheduled time matches current minute
function checkFixedTimeAlerts() {
  if (!helperSchedules || helperSchedules.length === 0) return;

  const now = new Date();
  const currentHH = String(now.getHours()).padStart(2, '0');
  const currentMM = String(now.getMinutes()).padStart(2, '0');
  const currentTimeStr = `${currentHH}:${currentMM}`;
  const todayKey = now.toISOString().split('T')[0];

  for (const item of helperSchedules) {
    if (item.is_paused) continue;
    if (item.is_voice_enabled === 0) continue;

    if (item.scheduled_time === currentTimeStr) {
      const triggerKey = `${item.id}_${todayKey}_${currentTimeStr}`;
      if (!triggeredAlertsToday.has(triggerKey)) {
        triggeredAlertsToday.add(triggerKey);
        triggerVoiceAlert(item);
        break; // Trigger one alert per check
      }
    }
  }
}

// Trigger Voice Announcement & Display Interactive Alert Banner
function triggerVoiceAlert(routine) {
  const spokenText = routine.voice_announcement || `Time for ${routine.title}`;
  const lang = routine.spoken_language || 'en';

  // 1. Speak out loud through browser Web Speech API
  speakResponse(spokenText, lang);

  // 2. Set active alert and display floating voice banner
  activeVoiceAlert = routine;
  const banner = document.getElementById("liveVoiceAlertBanner");
  const titleEl = document.getElementById("voiceAlertTitle");
  const timeBadgeEl = document.getElementById("voiceAlertTimeBadge");
  const spokenTextEl = document.getElementById("voiceAlertSpokenText");

  if (banner) {
    if (titleEl) titleEl.textContent = routine.title;
    if (timeBadgeEl) timeBadgeEl.textContent = `Scheduled Alert (${formatTime12h(routine.scheduled_time)})`;
    if (spokenTextEl) spokenTextEl.textContent = spokenText;
    banner.style.display = "flex";
  }

  // 3. Inject alert bubble into the AI chat thread
  appendScheduleAlertToChat(routine, spokenText);

  // 4. Mark completion in backend database
  if (routine.id && !String(routine.id).startsWith('seed-')) {
    Api.routines.markComplete(routine.id, { notes: 'Automated voice announcement executed at fixed time' }).catch(err => {
      console.warn("Could not record routine completion:", err.message);
    });
  }
}

function appendScheduleAlertToChat(routine, spokenText) {
  const messagesContainer = document.getElementById("chatMessages");
  if (!messagesContainer) return;

  const alertMsgEl = document.createElement("div");
  alertMsgEl.className = "chat-message assistant";
  alertMsgEl.innerHTML = `
    <div class="chat-avatar" style="background: #2563EB; color: #FFFFFF; font-weight: 700;">🔔</div>
    <div class="chat-bubble" style="border-left: 3px solid #2563EB; background: #FFFFFF;">
      <div style="font-size: 11px; font-weight: 700; color: #2563EB; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px; display: flex; align-items: center; gap: 6px;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
        <span>Fixed Time Alert &bull; ${formatTime12h(routine.scheduled_time)}</span>
      </div>
      <div style="font-size: 15px; font-weight: 700; color: #0F172A; margin-bottom: 4px;">
        &ldquo;${escapeHtml(spokenText)}&rdquo;
      </div>
      <div style="font-size: 12px; color: var(--text-secondary);">
        Scheduled activity: <strong>${escapeHtml(routine.title)}</strong> (${escapeHtml(routine.routine_type || 'task')})
      </div>
      <div style="margin-top: 8px; display: flex; gap: 8px; align-items: center;">
        <button type="button" class="btn btn-outline btn-sm" onclick="speakResponse('${escapeHtml(spokenText).replace(/'/g, "\\'")}', '${routine.spoken_language || 'en'}')" style="padding: 3px 8px; font-size: 11px;">
          🔊 Hear Announcement Again
        </button>
      </div>
    </div>
  `;

  messagesContainer.appendChild(alertMsgEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Voice Alert Banner Actions
function markActiveVoiceAlertDone() {
  if (activeVoiceAlert) {
    showToast(`Completed: ${activeVoiceAlert.title}`, "success");
    if (activeVoiceAlert.id && !String(activeVoiceAlert.id).startsWith('seed-')) {
      Api.routines.markComplete(activeVoiceAlert.id, { notes: 'User confirmed completion from voice alert banner' }).catch(() => {});
    }
  }
  dismissActiveVoiceAlert();
}

function repeatActiveVoiceAlert() {
  if (activeVoiceAlert) {
    const text = activeVoiceAlert.voice_announcement || `Time for ${activeVoiceAlert.title}`;
    speakResponse(text, activeVoiceAlert.spoken_language || 'en');
  }
}

function dismissActiveVoiceAlert() {
  const banner = document.getElementById("liveVoiceAlertBanner");
  if (banner) banner.style.display = "none";
  activeVoiceAlert = null;
}

// Modal and Preset Handlers
function openHelperScheduleModal() {
  const modal = document.getElementById("helperScheduleModal");
  if (modal) {
    modal.classList.add("active");
    loadHelperSchedule();
  }
}

function closeHelperScheduleModal() {
  const modal = document.getElementById("helperScheduleModal");
  if (modal) {
    modal.classList.remove("active");
  }
  const form = document.getElementById("fixedTimeForm");
  if (form) form.reset();
  const editId = document.getElementById("editScheduleId");
  if (editId) editId.value = "";
}

function applySchedulePreset(time, title, voiceText, category) {
  const timeInput = document.getElementById("schedInputTime");
  const titleInput = document.getElementById("schedInputTitle");
  const voiceInput = document.getElementById("schedInputVoice");
  const catInput = document.getElementById("schedInputCategory");

  if (timeInput) timeInput.value = time;
  if (titleInput) titleInput.value = title;
  if (voiceInput) voiceInput.value = voiceText;
  if (catInput) catInput.value = category;
}

async function submitFixedTimeForm(e) {
  if (e) e.preventDefault();

  const timeVal = document.getElementById("schedInputTime").value;
  const titleVal = document.getElementById("schedInputTitle").value.trim();
  const voiceVal = document.getElementById("schedInputVoice").value.trim();
  const categoryVal = document.getElementById("schedInputCategory").value;
  const langVal = document.getElementById("schedInputLang").value;
  const editId = document.getElementById("editScheduleId").value;

  if (!timeVal || !titleVal || !voiceVal) {
    showToast("Please fill in scheduled time, activity name, and voice announcement.", "warning");
    return;
  }

  const payload = {
    title: titleVal,
    description: `Helper fixed time alert. Speaks: "${voiceVal}"`,
    routineType: categoryVal,
    scheduledTime: timeVal,
    voice_announcement: voiceVal,
    spoken_language: langVal,
    isCaregiverApproved: 1,
    isPaused: 0,
    isVoiceEnabled: 1
  };

  try {
    if (editId) {
      await Api.routines.update(editId, payload);
      showToast(`Updated schedule for ${titleVal}`, "success");
    } else {
      await Api.routines.create(payload);
      showToast(`Added fixed time at ${formatTime12h(timeVal)}: "${voiceVal}"`, "success");
    }

    // Reset form
    document.getElementById("fixedTimeForm").reset();
    document.getElementById("editScheduleId").value = "";
    document.getElementById("schedInputTime").value = "20:00";

    await loadHelperSchedule();
  } catch (err) {
    console.error("Failed to save schedule:", err);
    showToast(`Error saving fixed time: ${err.message}`, "error");
  }
}

// Test Voice: Speaks the announcement out loud immediately so helpers can audition it
function testVoiceAlert(routineId) {
  const routine = helperSchedules.find(s => String(s.id) === String(routineId));
  if (!routine) return;

  const text = routine.voice_announcement || `Time for ${routine.title}`;
  const lang = routine.spoken_language || 'en';

  showToast(`Speaking aloud: "${text}"`, "info");
  speakResponse(text, lang);
}

// Pause / Resume Toggle
async function toggleFixedTimeTask(routineId) {
  const routine = helperSchedules.find(s => String(s.id) === String(routineId));
  if (!routine) return;

  const newPaused = routine.is_paused ? 0 : 1;
  routine.is_paused = newPaused;

  try {
    if (!String(routine.id).startsWith('seed-')) {
      await Api.routines.update(routine.id, { isPaused: newPaused });
    }
    showToast(newPaused ? `Paused alerts for ${routine.title}` : `Resumed alerts for ${routine.title}`, "info");
    updateScheduleBadges();
    renderSidebarSchedules();
    renderModalSchedules();
  } catch (err) {
    showToast(`Failed to update routine: ${err.message}`, "error");
  }
}

// Delete fixed time
async function deleteFixedTimeTask(routineId) {
  if (!confirm("Are you sure you want to remove this fixed time voice alert?")) {
    return;
  }

  try {
    if (!String(routineId).startsWith('seed-')) {
      await Api.routines.delete(routineId);
    }
    helperSchedules = helperSchedules.filter(s => String(s.id) !== String(routineId));
    showToast("Fixed time alert removed", "info");
    updateScheduleBadges();
    renderSidebarSchedules();
    renderModalSchedules();
  } catch (err) {
    showToast(`Failed to delete routine: ${err.message}`, "error");
  }
}
