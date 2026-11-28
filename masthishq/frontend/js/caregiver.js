/**
 * MASTHISHQ — CAREGIVER DASHBOARD CONTROLLER (PHASE 2)
 * Connected to live Node.js/Express/SQLite Caregiver Oversight Engine.
 */

let caregiverDashboardCache = null;

document.addEventListener("DOMContentLoaded", () => {
  loadCaregiverDashboard();
});

async function loadCaregiverDashboard() {
  try {
    const res = await Api.caregiver.getDashboard();
    if (res && res.data) {
      caregiverDashboardCache = res.data;
      renderPatientSummary(res.data.patient);
      renderPendingVerifications(res.data.pending_verifications || []);
      renderRecurringPatterns(res.data.assistance_patterns || []);
      renderCaregiverReminders(res.data.reminders_schedule || []);
    }

    const activityRes = await Api.caregiver.getActivity();
    if (activityRes && activityRes.data) {
      renderCaregiverAssistanceLogs(activityRes.data.recent_events || []);
    }

    // Phase 3: Knowledge Graph Duplicates
    await loadGraphDuplicates();

    // Phase 6: Proactive Routines, Contributions, and Personalization Patterns
    await loadCaregiverRoutines();
    await loadCaregiverContributions();
    await loadPersonalizationAssistancePatterns();

    // Phase 7: Operational Insights & Uncertainty Queue
    await loadCaregiverInsights();
    await loadUncertaintyReviewQueue();

    // Phase 8: Memory Conflicts & Contradictions
    await loadMemoryConflicts();
  } catch (err) {
    console.warn("Caregiver API unavailable, falling back to local view:", err.message);
    fallbackCaregiverView();
  }
}

function fallbackCaregiverView() {
  const patient = DB.get("patient") || { name: "Eleanor Vance", age: 74, lastActive: "15 minutes ago" };
  renderPatientSummary(patient);

  const memories = DB.get("memories") || [];
  const pending = memories.filter(m => !m.verified);
  renderPendingVerifications(pending);

  renderRecurringPatterns([
    { label: "Belonging Location (Reading Glasses)", count: 5, percentage: 65 },
    { label: "Daily Medication Schedule Inquiries", count: 4, percentage: 50 },
    { label: "Family Calendar & Visitor Confirmation", count: 3, percentage: 38 }
  ]);

  const reminders = DB.get("reminders") || [];
  renderCaregiverReminders(reminders);

  const logs = DB.get("assistanceLogs") || [];
  renderCaregiverAssistanceLogs(logs);
}

// Render Patient Profile Overview Card & Preferences
function renderPatientSummary(patient) {
  if (!patient) return;

  const nameEl = document.getElementById("cgPatientName");
  if (nameEl) nameEl.textContent = `${patient.name}${patient.profile && patient.profile.date_of_birth ? ' (DOB: ' + patient.profile.date_of_birth + ')' : ''}`;
  
  const lastActiveEl = document.getElementById("cgLastActive");
  if (lastActiveEl) lastActiveEl.textContent = `Patient Device Synced`;

  // Populate Personalization controls (Section 6C & Phase 8)
  const prefs = patient.profile?.assistance_preferences || {};
  const modeEl = document.getElementById("cgPrefAssistanceMode");
  if (modeEl && prefs.assistance_mode) modeEl.value = prefs.assistance_mode;

  const lvlEl = document.getElementById("cgPrefLevel");
  if (lvlEl && prefs.preferred_level) lvlEl.value = String(prefs.preferred_level);

  const langEl = document.getElementById("cgPrefLang");
  if (langEl && (prefs.preferred_language || patient.profile?.preferred_language)) {
    langEl.value = prefs.preferred_language || patient.profile.preferred_language;
  }

  const lengthEl = document.getElementById("cgPrefResponseLength");
  if (lengthEl && prefs.preferred_response_length) lengthEl.value = prefs.preferred_response_length;

  const speedEl = document.getElementById("cgPrefVoiceSpeed");
  if (speedEl && prefs.voice_speed) speedEl.value = prefs.voice_speed;
}

async function saveCaregiverPersonalization() {
  const mode = document.getElementById("cgPrefAssistanceMode") ? document.getElementById("cgPrefAssistanceMode").value : 'contextual';
  const level = parseInt(document.getElementById("cgPrefLevel").value, 10);
  const lang = document.getElementById("cgPrefLang").value;
  const length = document.getElementById("cgPrefResponseLength") ? document.getElementById("cgPrefResponseLength").value : 'standard';
  const speed = document.getElementById("cgPrefVoiceSpeed").value;

  try {
    await Api.personalization.updateProfile({
      assistance_mode: mode,
      preferred_level: level,
      preferred_response_length: length,
      preferred_language: lang,
      voice_speed: speed,
      caregiver_approved_preferences: true
    });

    await Api.settings.update({
      preferred_language: lang,
      assistance_preferences: {
        assistance_mode: mode,
        preferred_level: level,
        preferred_response_length: length,
        voice_speed: speed,
        caregiver_approved_preferences: true
      }
    });

    showToast("Patient cognitive preferences synchronized with database", "success");
  } catch (err) {
    showToast(err.message || "Failed to update patient preferences", "danger");
  }
}

let pendingMemoriesCache = [];

// Render Pending Memory Verifications Queue (Section 6A)
function renderPendingVerifications(pending) {
  pendingMemoriesCache = pending;
  const container = document.getElementById("pendingVerificationsTable");
  const countBadge = document.getElementById("pendingCountBadge");
  if (!container) return;

  if (countBadge) {
    countBadge.textContent = `${pending.length} pending`;
  }

  if (pending.length === 0) {
    container.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: var(--space-6); color: var(--text-secondary);">
          <div class="flex items-center justify-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--status-verified-text);"><path d="M20 6L9 17l-5-5"/></svg>
            <span>All memory records are currently verified by the care team.</span>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  container.innerHTML = pending.map(mem => `
    <tr>
      <td>
        <strong style="font-size: var(--font-size-sm);">${escapeHtml(mem.title)}</strong>
        <div style="font-size: var(--font-size-xs); color: var(--text-secondary); max-width: 280px; margin-top: 2px;">
          ${escapeHtml(mem.description || mem.snippet || '')}
        </div>
      </td>
      <td><span class="badge badge-neutral">${escapeHtml(mem.category)}</span></td>
      <td style="font-size: var(--font-size-xs);">${escapeHtml(mem.source_reference || mem.source_type || mem.source || 'Patient Report')}</td>
      <td style="font-size: var(--font-size-xs); color: var(--text-muted);">${escapeHtml(mem.event_date || mem.date || '')}</td>
      <td>
        <div class="flex items-center gap-2">
          <button class="btn btn-primary btn-sm" onclick="approveMemory(${mem.id})">
            Approve
          </button>
          <button class="btn btn-outline btn-sm" onclick="openCaregiverCorrectionModal(${mem.id})">
            Review &amp; Correct
          </button>
          <button class="btn btn-secondary btn-sm" onclick="flagMemoryForCorrection(${mem.id})">
            Flag
          </button>
        </div>
      </td>
    </tr>
  `).join("");
}

function openCaregiverCorrectionModal(id) {
  const mem = pendingMemoriesCache.find(m => m.id == id);
  if (!mem) return;

  document.getElementById("correctionMemoryId").value = mem.id;
  document.getElementById("correctionTitleInput").value = mem.title;
  document.getElementById("correctionCategoryInput").value = mem.category || 'Family';
  document.getElementById("correctionDateInput").value = mem.event_date || mem.date || '';
  document.getElementById("correctionDescInput").value = mem.description || mem.snippet || '';
  document.getElementById("correctionStatusInput").value = 'caregiver_verified';
  document.getElementById("correctionNoteInput").value = `Verified by Sarah Jenkins (Caregiver) on ${new Date().toLocaleDateString()}`;

  openModal("caregiverCorrectionModal");
}

async function handleSaveCaregiverCorrection(e) {
  e.preventDefault();
  const id = document.getElementById("correctionMemoryId").value;
  const title = document.getElementById("correctionTitleInput").value.trim();
  const category = document.getElementById("correctionCategoryInput").value;
  const date = document.getElementById("correctionDateInput").value;
  const description = document.getElementById("correctionDescInput").value.trim();
  const status = document.getElementById("correctionStatusInput").value;
  const note = document.getElementById("correctionNoteInput").value.trim();

  try {
    await Api.memories.update(id, {
      title,
      category,
      event_date: date || null,
      description,
      verification_status: status,
      source_reference: note || 'Caregiver Verified'
    });

    closeModal("caregiverCorrectionModal");
    showToast(`Memory #${id} updated and verified successfully`, "success");
    loadCaregiverDashboard();
  } catch (err) {
    showToast(err.message || "Failed to update memory", "danger");
  }
}

// Approve Pending Memory on Live Backend
async function approveMemory(id) {
  try {
    await Api.memories.update(id, {
      verification_status: 'caregiver_verified',
      source_reference: 'Caregiver Verified by Sarah Jenkins'
    });

    showToast(`Memory record #${id} verified and committed to graph`, "success");
    loadCaregiverDashboard();
  } catch (err) {
    showToast(err.message || "Failed to verify memory", "danger");
  }
}

// Flag Memory for Review
async function flagMemoryForCorrection(id) {
  confirmAction({
    title: "Flag Memory for Review",
    message: "Flag this record as 'needs_review' and notify attending physician Dr. Hayes?",
    confirmText: "Flag Record",
    onConfirm: async () => {
      try {
        await Api.memories.update(id, {
          verification_status: 'needs_review'
        });

        // Also log caregiver feedback
        await Api.assistance.submitFeedback({
          assistance_event_id: null,
          feedback: `Flagged memory #${id} for clinical review`,
          correction: 'Requires verification by attending physician or family'
        });

        showToast(`Memory #${id} flagged for clinical review`, "info");
        loadCaregiverDashboard();
      } catch (err) {
        showToast(err.message || "Failed to flag record", "danger");
      }
    }
  });
}

// Render Recent Assistance Interactions
function renderCaregiverAssistanceLogs(events) {
  const container = document.getElementById("cgAssistanceLogsList");
  if (!container) return;

  if (events.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No recent assistance encounters logged.</div>`;
    return;
  }

  container.innerHTML = events.map(e => `
    <div class="card-list-item">
      <div>
        <p style="font-size: var(--font-size-sm); font-weight: 500; color: var(--text-primary); margin-bottom: 2px;">
          Patient Query: "${escapeHtml(e.context || e.query || '')}"
        </p>
        <p style="font-size: var(--font-size-xs); color: var(--text-secondary);">
          Category: <strong>${escapeHtml(e.difficulty_category || 'general')}</strong> • Assistance Level: ${e.assistance_level || 3} • Outcome: ${escapeHtml(e.outcome || e.result || 'resolved')}
        </p>
        ${e.caregiver_feedback ? `<p style="font-size: var(--font-size-xs); color: var(--accent-blue); margin-top: 2px;">Note: "${escapeHtml(e.caregiver_feedback)}"</p>` : ''}
      </div>
      <div style="text-align: right; flex-shrink: 0;">
        <span class="badge ${e.outcome === 'resolved' || e.status === 'Verified' ? 'badge-verified' : 'badge-neutral'}">
          ${escapeHtml(e.outcome || e.status || 'Logged')}
        </span>
        <div style="font-size: 11px; color: var(--text-muted); margin-top: 4px;">${escapeHtml(e.created_at || e.time || '')}</div>
      </div>
    </div>
  `).join("");
}

// Render Recurring Assistance Patterns (Strictly Factual Frequency, No Invented Diagnostics)
function renderRecurringPatterns(patterns) {
  const container = document.getElementById("cgPatternsContainer");
  if (!container) return;

  if (patterns.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No recurring assistance bottlenecks detected in the last 7 days.</div>`;
    return;
  }

  container.innerHTML = patterns.map(p => `
    <div class="pattern-row">
      <div class="pattern-label-row">
        <span style="font-weight: 500; color: var(--text-primary);">${escapeHtml(p.label)}</span>
        <span style="color: var(--text-muted); font-size: 11px;">${p.count} inquiry${p.count === 1 ? '' : 'ies'} (${p.percentage}%)</span>
      </div>
      <div class="pattern-bar-bg">
        <div class="pattern-bar-fill" style="width: ${p.percentage}%;"></div>
      </div>
    </div>
  `).join("");
}

// Render Reminders on Caregiver Page
function renderCaregiverReminders(reminders) {
  const container = document.getElementById("cgRemindersList");
  if (!container) return;

  if (reminders.length === 0) {
    container.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No scheduled reminders for today.</div>`;
    return;
  }

  container.innerHTML = reminders.map(r => `
    <div class="card-list-item" style="padding: 8px 0;">
      <div>
        <h5 style="font-size: var(--font-size-sm); font-weight: 500;">${escapeHtml(r.title)}</h5>
        <span style="font-size: var(--font-size-xs); color: var(--text-muted);">${escapeHtml(r.reminder_time || r.time)}</span>
      </div>
      <span class="badge ${r.status === 'completed' || r.completed ? 'badge-verified' : 'badge-pending'}">
        ${r.status === 'completed' || r.completed ? 'Completed' : 'Pending Action'}
      </span>
    </div>
  `).join("");
}

// Phase 3: Personal Knowledge Graph Duplicate Detection & Resolution
async function loadGraphDuplicates() {
  const container = document.getElementById("duplicatesTableBody");
  const countBadge = document.getElementById("duplicatesCountBadge");
  if (!container) return;

  try {
    const res = await Api.ai.getGraphDuplicates();
    const duplicates = (res && res.data && res.data.duplicates) ? res.data.duplicates : [];
    renderDuplicatesTable(duplicates);
  } catch (err) {
    if (countBadge) countBadge.textContent = "0 detected";
    container.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">
          No duplicate entities detected in personal knowledge graph.
        </td>
      </tr>
    `;
  }
}

function renderDuplicatesTable(duplicates) {
  const container = document.getElementById("duplicatesTableBody");
  const countBadge = document.getElementById("duplicatesCountBadge");
  if (!container) return;

  if (countBadge) {
    countBadge.textContent = `${duplicates.length} detected`;
    countBadge.className = duplicates.length > 0 ? "badge badge-pending" : "badge badge-neutral";
  }

  if (duplicates.length === 0) {
    container.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: var(--space-6); color: var(--text-secondary);">
          <div class="flex items-center justify-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--status-verified-text);"><path d="M20 6L9 17l-5-5"/></svg>
            <span>No conflicting duplicate entities detected in Eleanor's knowledge graph.</span>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  container.innerHTML = duplicates.map(dup => `
    <tr>
      <td><span class="badge badge-neutral">${escapeHtml(dup.entity_type)}</span></td>
      <td>
        <strong>${escapeHtml(dup.item1.name || 'Candidate #1')}</strong>
        <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(dup.item1.relationship || dup.item1.location || dup.item1.type || '')}</div>
      </td>
      <td>
        <strong>${escapeHtml(dup.item2.name || 'Candidate #2')}</strong>
        <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(dup.item2.relationship || dup.item2.location || dup.item2.type || '')}</div>
      </td>
      <td style="font-size: 11px; color: var(--text-secondary);">
        ${escapeHtml(dup.reason)} (${Math.round((dup.similarity || 0) * 100)}% match)
      </td>
      <td>
        <button class="btn btn-primary btn-sm" onclick="mergeDuplicateNodes(${dup.item1.id}, ${dup.item2.id})">
          Merge &amp; Preserve
        </button>
      </td>
    </tr>
  `).join("");
}

async function mergeDuplicateNodes(primaryId, duplicateId) {
  confirmAction({
    title: "Merge Duplicate Entities",
    message: `Merge duplicate node #${duplicateId} into primary node #${primaryId}? All associated autobiographical relationships will be preserved.`,
    confirmText: "Merge Nodes",
    onConfirm: async () => {
      try {
        await Api.ai.mergeGraphNodes({
          primary_node_id: primaryId,
          duplicate_node_id: duplicateId
        });
        showToast("Entities merged successfully. Knowledge graph updated.", "success");
        loadGraphDuplicates();
      } catch (err) {
        showToast(err.message || "Failed to merge entities", "danger");
      }
    }
  });
}

// Phase 3 Multimodal: Caregiver Photo Upload Controller
let selectedCgPhotoBase64 = null;

function openUploadPhotoModal() {
  selectedCgPhotoBase64 = null;
  const form = document.getElementById("uploadPhotoForm");
  if (form) form.reset();
  const preview = document.getElementById("photoPreviewContainer");
  const dropArea = document.getElementById("photoDropArea");
  if (preview) preview.style.display = "none";
  if (dropArea) dropArea.style.display = "block";
  openModal("uploadPhotoModal");
}

function setupCaregiverPhotoUpload() {
  const dropArea = document.getElementById("photoDropArea");
  const fileInput = document.getElementById("photoFileInput");
  const changeBtn = document.getElementById("changePhotoBtn");
  const form = document.getElementById("uploadPhotoForm");

  if (!dropArea || !fileInput) return;

  dropArea.addEventListener("click", () => fileInput.click());
  if (changeBtn) changeBtn.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) handleCaregiverPhotoFile(file);
  });

  dropArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropArea.style.borderColor = "var(--accent-blue)";
  });
  dropArea.addEventListener("dragleave", () => {
    dropArea.style.borderColor = "var(--border-color)";
  });
  dropArea.addEventListener("drop", (e) => {
    e.preventDefault();
    dropArea.style.borderColor = "var(--border-color)";
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleCaregiverPhotoFile(e.dataTransfer.files[0]);
    }
  });

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const titleInput = document.getElementById("photoTitleInput");
      const title = titleInput ? titleInput.value.trim() : "";
      if (!title) {
        showToast("Please provide a title for this photograph", "warning");
        return;
      }

      const category = document.getElementById("photoCategoryInput")?.value || "Personal Experiences";
      const date = document.getElementById("photoDateInput")?.value || "";
      const desc = document.getElementById("photoDescInput")?.value.trim() || "";
      const peopleRaw = document.getElementById("photoPeopleInput")?.value.trim() || "";
      const people = peopleRaw ? peopleRaw.split(",").map(p => p.trim()).filter(Boolean) : [];

      const submitBtn = document.getElementById("submitPhotoUploadBtn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Analyzing & Uploading...";
      }

      try {
        await Api.memories.upload({
          title,
          description: desc || "Multimodal photograph memory uploaded by caregiver.",
          category,
          event_date: date || null,
          image_data: selectedCgPhotoBase64,
          people_linked: people
        });

        showToast(`Photograph memory "${title}" uploaded. Status: Unverified (Pending Review)`, "success");
        closeModal("uploadPhotoModal");
        loadCaregiverDashboard();
      } catch (err) {
        showToast(err.message || "Failed to upload photo memory", "danger");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Upload & Analyze";
        }
      }
    });
  }
}

function handleCaregiverPhotoFile(file) {
  if (!file.type.startsWith("image/")) {
    showToast("Please select a valid image file", "warning");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    selectedCgPhotoBase64 = e.target.result;
    const previewImg = document.getElementById("photoPreviewImg");
    const previewContainer = document.getElementById("photoPreviewContainer");
    const dropArea = document.getElementById("photoDropArea");

    if (previewImg) previewImg.src = selectedCgPhotoBase64;
    if (previewContainer) previewContainer.style.display = "block";
    if (dropArea) dropArea.style.display = "none";
  };
  reader.readAsDataURL(file);
}

// Phase 6: Proactive Routines Management
async function loadCaregiverRoutines() {
  const tbody = document.getElementById("caregiverRoutinesTableBody");
  const countBadge = document.getElementById("routinesCountBadge");
  if (!tbody) return;

  try {
    const res = await Api.routines.getAll();
    const routines = (res && res.data) ? res.data : [];
    if (countBadge) countBadge.textContent = `${routines.length} routines`;

    if (routines.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">
            No daily routines configured yet. Click "+ Add Routine" to establish schedule cues.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = routines.map(r => {
      const isActive = r.is_active === 1 || r.is_active === true;
      return `
        <tr>
          <td style="font-weight: 600; font-size: var(--font-size-sm); white-space: nowrap;">${escapeHtml(r.routine_time)}</td>
          <td>
            <strong>${escapeHtml(r.title)}</strong>
            <div style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">
              ${escapeHtml(r.description || 'Standard daily routine schedule cue.')}
            </div>
          </td>
          <td>
            <span class="routine-type-pill routine-${escapeHtml(r.category)}">${escapeHtml(r.category)}</span>
          </td>
          <td>
            <span class="badge ${isActive ? 'badge-verified' : 'badge-neutral'}">
              <span class="badge-dot"></span> ${isActive ? 'Active' : 'Paused'}
            </span>
          </td>
          <td>
            <div class="flex items-center gap-2">
              <button type="button" class="btn btn-outline btn-sm" onclick="handleTogglePauseRoutine(${r.id}, ${isActive ? 1 : 0})" style="padding: 2px 8px; font-size: 11px;">
                ${isActive ? 'Pause' : 'Resume'}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="handleDeleteRoutine(${r.id}, '${escapeHtml(r.title).replace(/'/g, "\\'")}')" style="padding: 2px 8px; font-size: 11px; color: #DC2626;">
                Delete
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    console.warn("Failed to load routines:", err.message);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">Unable to load routines from server.</td></tr>`;
    }
  }
}

function openAddRoutineModal() {
  const form = document.getElementById("addRoutineForm");
  if (form) form.reset();
  openModal("addRoutineModal");
}

async function handleSaveNewRoutine(e) {
  e.preventDefault();
  const title = document.getElementById("routineTitleInput")?.value.trim();
  const category = document.getElementById("routineCategoryInput")?.value;
  const routine_time = document.getElementById("routineTimeInput")?.value;
  const description = document.getElementById("routineDescInput")?.value.trim();

  if (!title || !routine_time) {
    showToast("Please provide routine name and scheduled time", "warning");
    return;
  }

  try {
    await Api.routines.create({
      title,
      category,
      routine_time,
      description
    });
    closeModal("addRoutineModal");
    showToast(`Routine "${title}" saved to Eleanor's daily plan`, "success");
    await loadCaregiverRoutines();
    await loadCaregiverContributions();
  } catch (err) {
    showToast(err.message || "Failed to save routine", "danger");
  }
}

async function handleTogglePauseRoutine(id, currentStatus) {
  try {
    const nextStatus = currentStatus === 1 ? 0 : 1;
    await Api.routines.update(id, { is_active: nextStatus });
    showToast(`Routine ${nextStatus === 1 ? 'activated' : 'paused'}`, "info");
    await loadCaregiverRoutines();
  } catch (err) {
    showToast(err.message || "Failed to update routine status", "danger");
  }
}

async function handleDeleteRoutine(id, title) {
  confirmAction({
    title: "Delete Routine",
    message: `Remove "${title}" from Eleanor's daily routine schedule?`,
    confirmText: "Delete Routine",
    isDanger: true,
    onConfirm: async () => {
      try {
        await Api.routines.delete(id);
        showToast(`Routine "${title}" deleted`, "info");
        await loadCaregiverRoutines();
      } catch (err) {
        showToast(err.message || "Failed to delete routine", "danger");
      }
    }
  });
}

// Phase 6: Caregiver Contributions & Verification Audit Trail
async function loadCaregiverContributions() {
  const tbody = document.getElementById("contributionsAuditTableBody");
  const countBadge = document.getElementById("contributionsCountBadge");
  if (!tbody) return;

  try {
    const res = await Api.caregiver.getContributions();
    const contributions = (res && res.data) ? res.data : [];
    if (countBadge) countBadge.textContent = `${contributions.length} recorded`;

    if (contributions.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">
            No caregiver contributions recorded yet.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = contributions.map(c => `
      <tr>
        <td>
          <strong>${escapeHtml(c.contribution_type === 'memory' ? (c.item_title || 'Memory Entry') : (c.item_title || 'Care Routine'))}</strong>
          <div style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">
            ${escapeHtml(c.action || 'Created or verified item')}
          </div>
        </td>
        <td>
          <span class="badge badge-neutral" style="text-transform: capitalize;">${escapeHtml(c.contribution_type || 'memory')}</span>
        </td>
        <td style="font-size: 12px; font-weight: 500;">
          ${escapeHtml(c.caregiver_name || 'Sarah Jenkins')}
        </td>
        <td>
          <span class="badge badge-verified" style="font-size: 10px;">
            <span class="badge-dot"></span> Verified Evidence
          </span>
        </td>
        <td style="font-size: 11px; color: var(--text-muted);">
          ${escapeHtml(c.created_at || new Date().toISOString().split('T')[0])}
        </td>
      </tr>
    `).join("");
  } catch (err) {
    console.warn("Failed to load caregiver contributions:", err.message);
  }
}

// Phase 6: Personalized Assistance Learning Patterns
async function loadPersonalizationAssistancePatterns() {
  const container = document.getElementById("cgPatternsContainer");
  if (!container) return;

  try {
    const res = await Api.personalization.getAssistancePatterns();
    if (res && res.data) {
      const data = res.data;
      const scaffolding = data.recommended_scaffolding || { name: "Level 2: Relational Anchor", description: "Provides associative memory anchors." };
      const breakdown = data.category_breakdown || [];

      let scaffoldingHtml = `
        <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 6px; padding: 10px 12px; margin-bottom: 12px;">
          <div class="flex items-center justify-between">
            <span style="font-size: 11px; font-weight: 600; color: #166534; text-transform: uppercase; letter-spacing: 0.05em;">Recommended Scaffolding Level</span>
            <span class="badge badge-verified" style="font-size: 10px;">${escapeHtml(scaffolding.name)}</span>
          </div>
          <p style="font-size: 11px; color: #15803D; margin-top: 4px; margin-bottom: 0;">${escapeHtml(scaffolding.description)}</p>
        </div>
      `;

      let barsHtml = '';
      if (breakdown.length === 0) {
        barsHtml = `<div style="padding: 10px; color: var(--text-muted); font-size: 13px;">No assistance interactions logged yet for this period.</div>`;
      } else {
        barsHtml = breakdown.map(p => `
          <div class="pattern-row">
            <div class="pattern-label-row">
              <span style="font-weight: 500; color: var(--text-primary);">${escapeHtml(p.label || p.category)}</span>
              <span style="color: var(--text-muted); font-size: 11px;">${p.count} inquiry${p.count === 1 ? '' : 'ies'} (${p.percentage}%)</span>
            </div>
            <div class="pattern-bar-bg">
              <div class="pattern-bar-fill" style="width: ${p.percentage}%;"></div>
            </div>
          </div>
        `).join("");
      }

      container.innerHTML = scaffoldingHtml + barsHtml;
    }
  } catch (err) {
    console.warn("Failed to load personalization assistance patterns:", err.message);
  }
}

let currentUncertaintyIdToResolve = null;
let uncertaintyRecordsCache = [];

// Phase 7: Operational Insights
async function loadCaregiverInsights() {
  const topCatEl = document.getElementById("insightTopCategory");
  const catDetailsEl = document.getElementById("insightCategoryDetails");
  const freqObjEl = document.getElementById("insightFrequentObjects");
  const objDetailsEl = document.getElementById("insightObjectsDetails");
  const uncertCountEl = document.getElementById("insightUncertaintyCount");
  const uncertDetailsEl = document.getElementById("insightUncertaintyDetails");

  try {
    const res = await Api.caregiver.getInsights();
    if (res && res.data) {
      const d = res.data;

      // 1. Top Category
      if (topCatEl) {
        if (d.frequent_assistance_categories && d.frequent_assistance_categories.length > 0) {
          const top = d.frequent_assistance_categories[0];
          const catName = top.category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
          topCatEl.textContent = `${catName} (${top.percentage}%)`;
          if (catDetailsEl) catDetailsEl.textContent = `${top.count} recorded inquiries over past 14 days`;
        } else {
          topCatEl.textContent = "No recent inquiries";
          if (catDetailsEl) catDetailsEl.textContent = "General orientation baseline";
        }
      }

      // 2. Frequent Objects
      if (freqObjEl) {
        if (d.frequently_searched_objects && d.frequently_searched_objects.length > 0) {
          const topObj = d.frequently_searched_objects[0];
          freqObjEl.textContent = `${topObj.object_name}`;
          if (objDetailsEl) objDetailsEl.textContent = `Habitual: "${topObj.most_frequent_location}" (${topObj.observation_count} sightings)`;
        } else {
          freqObjEl.textContent = "All belongings recorded";
          if (objDetailsEl) objDetailsEl.textContent = "No frequent search anomalies";
        }
      }

      // 3. Pending Uncertainties
      if (uncertCountEl) {
        const count = (d.pending_uncertainties || []).length;
        uncertCountEl.textContent = `${count} Pending`;
        if (uncertDetailsEl) {
          uncertDetailsEl.textContent = count === 0 ? "Autobiographical registry aligned" : `${count} ambiguity records require verification`;
        }
      }
    }
  } catch (err) {
    console.warn("Could not load caregiver insights:", err.message);
  }
}

// Phase 7: Uncertainty Review Queue
async function loadUncertaintyReviewQueue() {
  const table = document.getElementById("uncertaintyQueueTableBody");
  const badge = document.getElementById("uncertaintyQueueBadge");
  if (!table) return;

  try {
    const res = await Api.uncertainty.getReviewQueue();
    if (res && res.data) {
      const records = res.data.records || [];
      uncertaintyRecordsCache = records;
      if (badge) badge.textContent = `${records.length} Pending`;

      if (records.length === 0) {
        table.innerHTML = `
          <tr>
            <td colspan="5" style="text-align: center; padding: var(--space-5); color: var(--text-muted); font-size: var(--font-size-xs);">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--status-verified-text); margin-bottom: 4px;"><path d="M20 6L9 17l-5-5"/></svg>
              <div>No pending ambiguities or missing records. Patient inquiries are fully resolved.</div>
            </td>
          </tr>
        `;
        return;
      }

      table.innerHTML = records.map(r => {
        let typeBadge = "Ambiguous Entity";
        if (r.uncertainty_type === 'conflicting_dates') typeBadge = "Conflicting Dates";
        if (r.uncertainty_type === 'unverified_memory') typeBadge = "Unverified Record";
        if (r.uncertainty_type === 'missing_memory') typeBadge = "Missing Memory Gap";

        return `
          <tr>
            <td><span class="badge badge-pending" style="font-size: 10px;">${typeBadge}</span></td>
            <td><strong style="font-size: var(--font-size-xs);">${escapeHtml(r.query_or_context || '')}</strong></td>
            <td style="font-size: var(--font-size-xs); color: var(--text-secondary); max-width: 260px;">${escapeHtml(r.details || r.clarification_prompt || '')}</td>
            <td style="font-size: var(--font-size-xs); color: var(--text-muted);">${escapeHtml(r.created_at || 'Recent')}</td>
            <td>
              <button class="btn btn-primary btn-sm" onclick="openResolveUncertaintyModal(${r.id})" style="font-size: 11px; padding: 3px 8px;">
                Resolve
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }
  } catch (err) {
    console.warn("Could not load uncertainty queue:", err.message);
  }
}

function openResolveUncertaintyModal(id) {
  const rec = uncertaintyRecordsCache.find(r => r.id === id);
  if (!rec) return;

  currentUncertaintyIdToResolve = id;
  const promptEl = document.getElementById("resolveUncertaintyPrompt");
  if (promptEl) {
    promptEl.innerHTML = `
      <strong>Issue:</strong> ${escapeHtml(rec.details || rec.clarification_prompt || rec.query_or_context)}<br>
      <span style="color: var(--text-muted);">Inquiry was: "${escapeHtml(rec.query_or_context)}"</span>
    `;
  }
  const form = document.getElementById("resolveUncertaintyForm");
  if (form) form.reset();
  openModal("resolveUncertaintyModal");
}

document.addEventListener("DOMContentLoaded", () => {
  setupCaregiverPhotoUpload();

  const resolveForm = document.getElementById("resolveUncertaintyForm");
  if (resolveForm) {
    resolveForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!currentUncertaintyIdToResolve) return;

      const notes = document.getElementById("resolveNotesInput").value.trim();
      if (!notes) return;

      try {
        await Api.uncertainty.resolve(currentUncertaintyIdToResolve, {
          status: 'resolved_by_caregiver',
          notes
        });
        showToast("Uncertainty record resolved and logged to audit trail", "success");
        closeModal("resolveUncertaintyModal");
        currentUncertaintyIdToResolve = null;
        await loadUncertaintyReviewQueue();
        await loadCaregiverInsights();
      } catch (err) {
        showToast("Failed to resolve: " + err.message, "danger");
      }
    });
  }
});

// Phase 8: Memory Conflicts & Contradictions Review
async function loadMemoryConflicts() {
  const tableBody = document.getElementById("memoryConflictsTableBody");
  const badge = document.getElementById("memoryConflictsBadge");
  if (!tableBody) return;

  try {
    const res = await Api.memories.getConflicts();
    const conflicts = (res && res.data) ? res.data : [];

    if (badge) {
      if (conflicts.length === 0) {
        badge.className = "badge badge-verified";
        badge.textContent = "0 Active Conflicts";
      } else {
        badge.className = "badge badge-error";
        badge.textContent = `${conflicts.length} Differing Record${conflicts.length > 1 ? 's' : ''}`;
      }
    }

    if (conflicts.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">
            No conflicting dates or contradictory event records detected. All memories verified consistent.
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = conflicts.map(c => `
      <tr>
        <td><strong>${escapeHtml(c.title)}</strong></td>
        <td><span class="badge badge-warning" style="font-size: 10px;">${escapeHtml(c.conflict_type || 'Conflicting Dates')}</span></td>
        <td>
          <div style="font-size: 11px;">
            Primary: <strong>${escapeHtml(c.primary_memory?.event_date || 'N/A')}</strong> (${escapeHtml(c.primary_memory?.verification_status || '')})
          </div>
          <div style="font-size: 11px; color: var(--status-error-text);">
            Conflicting: <strong>${escapeHtml(c.conflicting_memory?.event_date || 'N/A')}</strong> (${escapeHtml(c.conflicting_memory?.verification_status || '')})
          </div>
          <div style="font-size: 10px; color: var(--text-muted); margin-top: 2px;">
            ${escapeHtml(c.recommendation || '')}
          </div>
        </td>
        <td><span class="badge badge-pending">Needs Caregiver Choice</span></td>
        <td>
          <button type="button" class="btn btn-primary btn-sm" onclick="confirmDateAction('${escapeHtml(c.title)}', '${escapeHtml(c.primary_memory?.event_date || '')}', ${c.primary_memory?.id || 0}, ${c.conflicting_memory?.id || 0})">
            Confirm Authoritative Date
          </button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    console.warn("Failed to load memory conflicts:", err.message);
    if (tableBody) {
      tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 16px;">Unable to load memory conflicts</td></tr>`;
    }
  }
}

async function confirmDateAction(title, preferredDate, primaryId, conflictingId) {
  const chosenDate = prompt(`Confirm authoritative date for "${title}":`, preferredDate);
  if (!chosenDate) return;

  try {
    if (primaryId) {
      await Api.memories.update(primaryId, {
        event_date: chosenDate,
        verification_status: 'caregiver_verified'
      });
    }
    if (conflictingId) {
      await Api.memories.update(conflictingId, {
        event_date: chosenDate,
        verification_status: 'caregiver_verified'
      });
    }
    showToast(`Authoritative date confirmed: ${chosenDate}`, "success");
    await loadMemoryConflicts();
  } catch (err) {
    showToast(`Failed to update: ${err.message}`, "danger");
  }
}

window.openUploadPhotoModal = openUploadPhotoModal;
window.mergeDuplicateNodes = mergeDuplicateNodes;
window.openAddRoutineModal = openAddRoutineModal;
window.handleSaveNewRoutine = handleSaveNewRoutine;
window.handleTogglePauseRoutine = handleTogglePauseRoutine;
window.handleDeleteRoutine = handleDeleteRoutine;
window.openResolveUncertaintyModal = openResolveUncertaintyModal;
window.loadMemoryConflicts = loadMemoryConflicts;
window.confirmDateAction = confirmDateAction;
