/**
 * MASTHISHQ — PERSONAL MEMORIES CONTROLLER (PHASE 2)
 * Connected to live Node.js/Express/SQLite Evidence-Verified Memory Engine.
 */

let currentCategory = "all";
let currentVerification = "all";
let currentSearch = "";
let currentPerson = "all";
let currentPhotosOnly = false;
let currentMemoryIdUnderEdit = null;
let loadedMemoriesCache = [];

document.addEventListener("DOMContentLoaded", () => {
  renderMemories();
  setupMemoryFilters();
  setupMemoryForms();
});

// Setup Filter & Search Listeners
function setupMemoryFilters() {
  const searchInput = document.getElementById("memorySearchInput");
  if (searchInput) {
    let debounceTimer;
    searchInput.addEventListener("input", (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        currentSearch = e.target.value.toLowerCase().trim();
        renderMemories();
      }, 250);
    });
  }

  // Category Tab Buttons
  document.querySelectorAll(".category-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".category-tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentCategory = btn.getAttribute("data-category") || "all";
      renderMemories();
    });
  });

  // Verification Status Select
  const statusSelect = document.getElementById("statusFilterSelect");
  if (statusSelect) {
    statusSelect.addEventListener("change", (e) => {
      currentVerification = e.target.value;
      renderMemories();
    });
  }

  // Person Filter Select (Section 4A)
  const personSelect = document.getElementById("personFilterSelect");
  if (personSelect) {
    personSelect.addEventListener("change", (e) => {
      currentPerson = e.target.value;
      renderMemories();
    });
  }

  // Photos Only Checkbox Filter (Section 4A)
  const photoCheck = document.getElementById("photoOnlyFilter");
  if (photoCheck) {
    photoCheck.addEventListener("change", (e) => {
      currentPhotosOnly = e.target.checked;
      renderMemories();
    });
  }
}

// Render Memories Grid from Live API
async function renderMemories() {
  const container = document.getElementById("memoriesGrid");
  const countBadge = document.getElementById("memoryTotalCount");
  if (!container) return;

  container.innerHTML = `
    <div style="grid-column: 1 / -1; padding: 30px; text-align: center; color: var(--text-muted); font-size: var(--font-size-sm);">
      Loading memories from database...
    </div>
  `;

  try {
    const res = await Api.memories.getAll({
      category: currentCategory,
      verification_status: currentVerification,
      search: currentSearch
    });

    if (res && res.data) {
      loadedMemoriesCache = res.data;
      populatePersonFilter(res.data);

      let filtered = res.data;
      if (currentPerson !== 'all') {
        filtered = filtered.filter(m => {
          const people = Array.isArray(m.people_linked) ? m.people_linked : (m.people || []);
          return people.some(p => p.toLowerCase() === currentPerson.toLowerCase()) ||
                 (m.description && m.description.toLowerCase().includes(currentPerson.toLowerCase()));
        });
      }
      if (currentPhotosOnly) {
        filtered = filtered.filter(m => Boolean(m.media_url || (m.source_reference && m.source_reference.startsWith('/uploads/'))));
      }

      displayMemories(filtered, container, countBadge);
    }
  } catch (err) {
    console.warn("Backend API unavailable, using local memory store:", err.message);
    fallbackRenderMemories(container, countBadge);
  }
}

function populatePersonFilter(memories) {
  const select = document.getElementById("personFilterSelect");
  if (!select) return;
  const currentVal = select.value;
  const peopleSet = new Set();
  memories.forEach(m => {
    const list = Array.isArray(m.people_linked) ? m.people_linked : (m.people || []);
    list.forEach(p => {
      if (p && p.trim()) peopleSet.add(p.trim());
    });
  });

  const options = ['<option value="all">Person: All</option>'];
  Array.from(peopleSet).sort().forEach(person => {
    options.push(`<option value="${escapeHtml(person)}">${escapeHtml(person)}</option>`);
  });
  select.innerHTML = options.join('');
  if (Array.from(peopleSet).includes(currentVal)) {
    select.value = currentVal;
  }
}

function displayMemories(memories, container, countBadge) {
  if (countBadge) {
    countBadge.textContent = `${memories.length} memories`;
  }

  if (memories.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </div>
        <h4 class="empty-state-title">No matching memories found</h4>
        <p class="empty-state-desc">Try adjusting your category filter, verification status, or search query.</p>
        <button class="btn btn-secondary btn-sm" onclick="resetMemoryFilters()">Reset Filters</button>
      </div>
    `;
    return;
  }

  container.innerHTML = memories.map(mem => {
    const isVerified = mem.verification_status === 'caregiver_verified' || mem.verification_status === 'evidence_supported';
    let badgeClass = 'badge-pending';
    let badgeLabel = 'Pending Review';

    if (mem.verification_status === 'caregiver_verified') {
      badgeClass = 'badge-verified';
      badgeLabel = 'Caregiver Verified';
    } else if (mem.verification_status === 'evidence_supported') {
      badgeClass = 'badge-verified';
      badgeLabel = 'Evidence Supported';
    } else if (mem.verification_status === 'needs_review') {
      badgeClass = 'badge-pending';
      badgeLabel = 'Needs Review';
    }

    const people = Array.isArray(mem.people_linked) ? mem.people_linked : (mem.people || []);

    return `
      <div class="memory-item-card" id="card-${mem.id}">
        <div class="memory-item-meta">
          <span class="badge badge-neutral">${escapeHtml(mem.category)}</span>
          <span>${escapeHtml(mem.event_date || mem.date || '')}</span>
        </div>
        <h3 class="memory-item-title">${escapeHtml(mem.title)}</h3>
        ${mem.media_url ? `<div style="margin-bottom: 8px;"><img src="${escapeHtml(mem.media_url)}" alt="Memory photograph" style="width: 100%; max-height: 140px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-color);"></div>` : ''}
        <p class="memory-item-snippet">${escapeHtml(mem.description || mem.snippet || '')}</p>
        ${mem.ai_extracted_notes ? `<div style="font-size: 11px; color: var(--accent-blue); background: #F0F7FF; border: 1px solid #BFDBFE; border-radius: 4px; padding: 6px 8px; margin: 6px 0;"><strong>AI Visual Notes:</strong> ${escapeHtml(mem.ai_extracted_notes)}</div>` : ''}
        
        <div style="font-size: var(--font-size-xs); color: var(--text-secondary); margin-top: auto;">
          <strong>Source:</strong> ${escapeHtml(mem.source_reference || mem.source_type || mem.source || 'Patient Report')}
        </div>

        <div class="memory-item-tags">
          <span class="badge ${badgeClass}">
            <span class="badge-dot"></span>
            ${escapeHtml(badgeLabel)}
          </span>
          ${people.map(p => `<span class="badge badge-neutral">${escapeHtml(p)}</span>`).join('')}
        </div>

        <div class="flex items-center justify-between" style="border-top: 1px solid var(--border-light); padding-top: var(--space-3); margin-top: var(--space-2);">
          <button class="btn btn-secondary btn-sm" onclick="viewMemoryDetails(${mem.id})">View Details</button>
          <div class="flex items-center gap-2">
            <button class="btn-icon" title="Edit Memory" onclick="openEditMemoryModal(${mem.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="btn-icon" title="Delete Memory" onclick="handleDeleteMemory(${mem.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function fallbackRenderMemories(container, countBadge) {
  const memories = DB.get("memories") || [];
  loadedMemoriesCache = memories;
  displayMemories(memories, container, countBadge);
}

function resetMemoryFilters() {
  currentCategory = "all";
  currentVerification = "all";
  currentSearch = "";
  const sInput = document.getElementById("memorySearchInput");
  if (sInput) sInput.value = "";
  const vSelect = document.getElementById("statusFilterSelect");
  if (vSelect) vSelect.value = "all";
  document.querySelectorAll(".category-tab-btn").forEach((b, idx) => {
    b.classList.toggle("active", idx === 0);
  });
  renderMemories();
}

// Memory Forms & Actions Setup
function setupMemoryForms() {
  const addForm = document.getElementById("memoryForm");
  if (addForm) {
    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validateForm(addForm)) {
        showToast("Please fill in all required fields", "warning");
        return;
      }

      const title = document.getElementById("memoryTitleInput").value.trim();
      const category = document.getElementById("memoryCategoryInput").value;
      const date = document.getElementById("memoryDateInput").value;
      const snippet = document.getElementById("memorySnippetInput").value.trim();
      const peopleRaw = document.getElementById("memoryPeopleInput").value.trim();
      const source = document.getElementById("memorySourceInput").value.trim() || "Patient Report";
      const evidence = document.getElementById("memoryEvidenceInput").value.trim() || null;

      const peopleLinked = peopleRaw ? peopleRaw.split(",").map(p => p.trim()).filter(Boolean) : ["Eleanor Vance"];

      try {
        if (currentMemoryIdUnderEdit) {
          // Edit existing memory
          await Api.memories.update(currentMemoryIdUnderEdit, {
            title,
            description: snippet,
            category,
            event_date: date,
            source_type: source,
            source_reference: evidence,
            people_linked: peopleLinked
          });
          showToast(`Memory "${title}" updated successfully`, "success");
        } else {
          // Create new memory
          const res = await Api.memories.create({
            title,
            description: snippet,
            category,
            event_date: date,
            source_type: source,
            source_reference: evidence,
            people_linked: peopleLinked
          });

          if (res && res.data && res.data.verification_status === 'needs_review') {
            showToast(`Memory saved! Flagged for review due to potential overlap with existing record.`, "warning", 5000);
          } else {
            showToast(`Memory "${title}" saved (unverified by default)`, "success");
          }
        }

        closeModal("memoryModal");
        addForm.reset();
        currentMemoryIdUnderEdit = null;
        renderMemories();
      } catch (err) {
        showToast(err.message || "Failed to save memory", "danger");
      }
    });
  }
}

function openAddMemoryModal() {
  currentMemoryIdUnderEdit = null;
  const form = document.getElementById("memoryForm");
  if (form) form.reset();
  const title = document.getElementById("memoryModalTitle");
  if (title) title.textContent = "Add New Memory";
  const dateInput = document.getElementById("memoryDateInput");
  if (dateInput) dateInput.value = new Date().toISOString().split("T")[0];
  openModal("memoryModal");
}

function openEditMemoryModal(id) {
  const mem = loadedMemoriesCache.find(m => m.id == id);
  if (!mem) return;

  currentMemoryIdUnderEdit = id;
  document.getElementById("memoryModalTitle").textContent = "Edit Memory";
  document.getElementById("memoryTitleInput").value = mem.title;
  document.getElementById("memoryCategoryInput").value = mem.category;
  document.getElementById("memoryDateInput").value = mem.event_date || mem.date || '';
  document.getElementById("memorySnippetInput").value = mem.description || mem.snippet || '';
  const people = Array.isArray(mem.people_linked) ? mem.people_linked : (mem.people || []);
  document.getElementById("memoryPeopleInput").value = people.join(", ");
  document.getElementById("memorySourceInput").value = mem.source_type || mem.source || '';
  document.getElementById("memoryEvidenceInput").value = mem.source_reference || mem.evidence || '';

  openModal("memoryModal");
}

function viewMemoryDetails(id) {
  const mem = loadedMemoriesCache.find(m => m.id == id);
  if (!mem) return;

  document.getElementById("detailTitle").textContent = mem.title;
  document.getElementById("detailCategory").textContent = mem.category;
  document.getElementById("detailDate").textContent = mem.event_date || mem.date || 'Not specified';
  document.getElementById("detailSnippet").textContent = mem.description || mem.snippet || '';

  // 1. Photo preview (Section 4D)
  const photoContainer = document.getElementById("detailPhotoContainer");
  const photoImg = document.getElementById("detailPhotoImg");
  const mediaPath = mem.media_url || (mem.source_reference && mem.source_reference.startsWith('/uploads/') ? mem.source_reference : null);
  if (mediaPath && photoContainer && photoImg) {
    photoImg.src = mediaPath;
    photoContainer.style.display = "block";
  } else if (photoContainer) {
    photoContainer.style.display = "none";
  }

  // 2. Source Explorer (Section 4D)
  const srcType = mem.source_type || (mediaPath ? 'photograph_upload' : 'patient_report');
  const srcTypeEl = document.getElementById("detailSourceType");
  if (srcTypeEl) srcTypeEl.textContent = formatSourceTypeName(srcType);

  const srcRefEl = document.getElementById("detailSource");
  if (srcRefEl) srcRefEl.textContent = mem.source_reference || mem.source_type || 'Direct Recollection';

  const isVerified = mem.verification_status === 'caregiver_verified' || mem.verification_status === 'evidence_supported';
  const statusEl = document.getElementById("detailStatus");
  if (statusEl) {
    statusEl.className = `badge ${isVerified ? 'badge-verified' : 'badge-pending'}`;
    statusEl.innerHTML = `<span class="badge-dot"></span> ${escapeHtml(mem.verification_status || 'unverified')}`;
  }

  const auditEl = document.getElementById("detailVerificationAudit");
  if (auditEl) {
    auditEl.textContent = isVerified ? "Caregiver Confirmed & Grounded" : "Provisional / Pending Caregiver Confirmation";
    auditEl.style.color = isVerified ? "#15803D" : "#B45309";
  }

  const peopleContainer = document.getElementById("detailPeopleTags");
  const people = Array.isArray(mem.people_linked) ? mem.people_linked : (mem.people || []);
  if (peopleContainer) {
    peopleContainer.innerHTML = people.length > 0
      ? people.map(p => `<span class="badge badge-neutral">${escapeHtml(p)}</span>`).join("")
      : '<span style="color: var(--text-muted); font-size: 12px;">No specific contacts linked</span>';
  }

  // 3. Connected & Related Memories (Section 4B)
  renderRelatedMemories(mem);

  // 4. Voice Audio Playback for Memory Entry (Phase 6 Voice Experience)
  const audioBtn = document.getElementById("btnPlayMemoryAudio");
  const audioBtnText = document.getElementById("btnPlayMemoryAudioText");
  if (audioBtn) {
    // Clone to clear any previous event listeners
    const newAudioBtn = audioBtn.cloneNode(true);
    audioBtn.parentNode.replaceChild(newAudioBtn, audioBtn);

    newAudioBtn.addEventListener("click", () => {
      if ('speechSynthesis' in window) {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
          const txt = document.getElementById("btnPlayMemoryAudioText");
          if (txt) txt.textContent = "Listen to Memory";
          return;
        }

        const narrative = `${mem.title}. ${mem.description || mem.snippet || ''}`;
        const utterance = new SpeechSynthesisUtterance(narrative);
        utterance.rate = 0.9;
        utterance.onend = () => {
          const txt = document.getElementById("btnPlayMemoryAudioText");
          if (txt) txt.textContent = "Listen to Memory";
        };
        utterance.onerror = () => {
          const txt = document.getElementById("btnPlayMemoryAudioText");
          if (txt) txt.textContent = "Listen to Memory";
        };

        const txt = document.getElementById("btnPlayMemoryAudioText");
        if (txt) txt.textContent = "Stop Audio";
        window.speechSynthesis.speak(utterance);
      } else {
        showToast("Speech synthesis not supported in this browser", "info");
      }
    });
  }

  openModal("memoryDetailModal");
}

function formatSourceTypeName(type) {
  const map = {
    'photograph_upload': 'Original Photograph Upload',
    'photo': 'Photograph Evidence',
    'patient_report': 'Spoken / Recollected Memory',
    'caregiver_entry': 'Caregiver Diary Record',
    'document_scan': 'Historical Document Scan'
  };
  return map[type] || type;
}

function renderRelatedMemories(currentMem) {
  const container = document.getElementById("detailRelatedMemories");
  if (!container) return;

  const currentPeople = new Set((currentMem.people_linked || []).map(p => p.toLowerCase()));
  
  // Find memories sharing person, category, or year
  const related = loadedMemoriesCache.filter(m => {
    if (m.id === currentMem.id) return false;
    const mPeople = (m.people_linked || []).map(p => p.toLowerCase());
    const sharesPerson = mPeople.some(p => currentPeople.has(p));
    const sharesCategory = m.category === currentMem.category;
    return sharesPerson || sharesCategory;
  }).slice(0, 3);

  if (related.length === 0) {
    container.innerHTML = `<p style="font-size: var(--font-size-xs); color: var(--text-muted); padding: 6px 0;">No directly connected memories recorded yet.</p>`;
    return;
  }

  container.innerHTML = related.map(rel => `
    <div style="border: 1px solid var(--border-color); border-radius: 4px; padding: 10px; background: #FFFFFF; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px;" onclick="viewMemoryDetails(${rel.id})">
      <div>
        <div style="font-weight: 600; font-size: var(--font-size-xs); color: var(--text-primary);">${escapeHtml(rel.title)}</div>
        <div style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">${escapeHtml((rel.description || '').substring(0, 80))}...</div>
      </div>
      <span class="badge badge-neutral" style="font-size: 10px; flex-shrink: 0;">${escapeHtml(rel.category)}</span>
    </div>
  `).join('');
}

function handleDeleteMemory(id) {
  const mem = loadedMemoriesCache.find(m => m.id == id);
  if (!mem) return;

  confirmAction({
    title: "Delete Memory",
    message: `Are you sure you want to permanently delete "${mem.title}"?`,
    confirmText: "Delete Memory",
    isDanger: true,
    onConfirm: async () => {
      try {
        await Api.memories.delete(id);
        showToast(`Memory "${mem.title}" deleted`, "info");
        renderMemories();
      } catch (err) {
        showToast(err.message || "Failed to delete memory", "danger");
      }
    }
  });
}

// Phase 3 Multimodal: Photo Memory Upload Controller
let selectedPhotoBase64 = null;

function openUploadPhotoModal() {
  selectedPhotoBase64 = null;
  const form = document.getElementById("uploadPhotoForm");
  if (form) form.reset();
  const preview = document.getElementById("photoPreviewContainer");
  const dropArea = document.getElementById("photoDropArea");
  if (preview) preview.style.display = "none";
  if (dropArea) dropArea.style.display = "block";
  openModal("uploadPhotoModal");
}

function setupPhotoUpload() {
  const dropArea = document.getElementById("photoDropArea");
  const fileInput = document.getElementById("photoFileInput");
  const changeBtn = document.getElementById("changePhotoBtn");
  const form = document.getElementById("uploadPhotoForm");

  if (!dropArea || !fileInput) return;

  dropArea.addEventListener("click", () => fileInput.click());
  if (changeBtn) changeBtn.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) handlePhotoFile(file);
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
      handlePhotoFile(e.dataTransfer.files[0]);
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
          description: desc || "Multimodal photograph memory uploaded.",
          category,
          event_date: date || null,
          image_data: selectedPhotoBase64,
          people_linked: people
        });

        showToast(`Photograph memory "${title}" uploaded. Status: Unverified (Pending Review)`, "success");
        closeModal("uploadPhotoModal");
        renderMemories();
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

function handlePhotoFile(file) {
  if (!file.type.startsWith("image/")) {
    showToast("Please select a valid image file", "warning");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    selectedPhotoBase64 = e.target.result;
    const previewImg = document.getElementById("photoPreviewImg");
    const previewContainer = document.getElementById("photoPreviewContainer");
    const dropArea = document.getElementById("photoDropArea");

    if (previewImg) previewImg.src = selectedPhotoBase64;
    if (previewContainer) previewContainer.style.display = "block";
    if (dropArea) dropArea.style.display = "none";
  };
  reader.readAsDataURL(file);
}

// Hook setup into DOMContentLoaded
document.addEventListener("DOMContentLoaded", () => {
  setupPhotoUpload();
});

window.openUploadPhotoModal = openUploadPhotoModal;
