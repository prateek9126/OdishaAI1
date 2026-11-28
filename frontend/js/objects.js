/**
 * MASTHISHQ — OBJECT MEMORY CONTROLLER (PHASE 2)
 * Connected to live Node.js/Express/SQLite object & location history repository.
 */

let cameraMediaStream = null;
let currentObjectIdUnderAction = null;
let loadedObjectsCache = [];
let frequentLocationsCache = {};

document.addEventListener("DOMContentLoaded", () => {
  renderObjects();
  setupCameraDemo();
  setupObjectForms();
  setupObjectDetection();

  // Check URL query parameters (e.g. ?mode=scan from dashboard)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("mode") === "scan") {
    setTimeout(() => {
      performEnvironmentalScan();
    }, 400);
  }
});

// Phase 7: Explicit Environmental Scene Analysis
async function performEnvironmentalScan() {
  const videoEl = document.getElementById("cameraPreviewVideo");
  const locSelect = document.getElementById("cameraLocationSelect");
  const roomHint = locSelect ? locSelect.value : 'Living Room Side Table';
  const scanCard = document.getElementById("environmentalScanCard");
  const descEl = document.getElementById("sceneDescriptionText");
  const listEl = document.getElementById("belongingsScanList");
  const timeEl = document.getElementById("scanTimestamp");

  showToast("Executing explicit environmental scene analysis...", "info", 2000);

  let imageBase64 = null;
  if (cameraMediaStream && videoEl && videoEl.videoWidth) {
    try {
      const snapCanvas = document.createElement("canvas");
      snapCanvas.width = videoEl.videoWidth;
      snapCanvas.height = videoEl.videoHeight;
      const ctx = snapCanvas.getContext("2d");
      ctx.drawImage(videoEl, 0, 0, snapCanvas.width, snapCanvas.height);
      imageBase64 = snapCanvas.toDataURL("image/jpeg", 0.85);
    } catch (e) {
      console.warn("Snapshot capture warning:", e);
    }
  }

  try {
    const res = await Api.environment.analyze({
      imageBase64,
      roomHint
    });

    if (res && res.data && scanCard && descEl && listEl) {
      const d = res.data;
      descEl.textContent = d.scene_description || "Domestic environment surface analyzed.";
      if (timeEl) timeEl.textContent = new Date().toLocaleTimeString();

      if (d.matched_belongings && d.matched_belongings.length > 0) {
        listEl.innerHTML = d.matched_belongings.map(b => `
          <div style="padding: 10px 12px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 6px;">
            <div style="font-weight: 600; font-size: var(--font-size-sm); color: var(--text-primary); margin-bottom: 4px;">
              ${escapeHtml(b.object_name)}
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; font-size: 11px; margin-top: 6px;">
              <div style="background: #ECFDF5; border: 1px solid #A7F3D0; padding: 6px 8px; border-radius: 4px; color: #065F46;">
                <strong>1. Current Detection:</strong><br>
                ${escapeHtml(b.current_visual_detection.detected ? `${b.current_visual_detection.room} (${Math.round(b.current_visual_detection.confidence * 100)}%)` : 'Not in frame')}
              </div>
              <div style="background: #EFF6FF; border: 1px solid #BFDBFE; padding: 6px 8px; border-radius: 4px; color: #1E40AF;">
                <strong>2. Last Recorded:</strong><br>
                ${escapeHtml(b.historical_last_location.location || 'None')}
              </div>
              <div style="background: #F8FAFC; border: 1px solid #CBD5E1; padding: 6px 8px; border-radius: 4px; color: #334155;">
                <strong>3. Most Frequent:</strong><br>
                ${escapeHtml(b.most_frequent_location.location || 'Calculating...')}
              </div>
            </div>
          </div>
        `).join('');
      } else {
        listEl.innerHTML = `
          <div style="padding: 10px; color: var(--text-muted); font-size: 11px;">
            No tracked belongings matched in current frame. Visible items: ${escapeHtml((d.detected_objects || []).map(o => o.label).join(', ') || 'General furniture and domestic surfaces')}.
          </div>
        `;
      }

      scanCard.style.display = "block";
      showToast("Environmental analysis completed", "success");
    }
  } catch (err) {
    showToast("Environmental scan error: " + err.message, "danger");
  }
}

function setupObjectDetection() {
  const detectBtn = document.getElementById("detectObjectsBtn");
  if (!detectBtn) return;

  detectBtn.addEventListener("click", async () => {
    await performObjectDetection();
  });
}

async function performObjectDetection() {
  const videoEl = document.getElementById("cameraPreviewVideo");
  const locSelect = document.getElementById("cameraLocationSelect");
  const selectedLocation = locSelect ? locSelect.value : 'Living Room Side Table';
  const overlayCanvas = document.getElementById("cameraOverlayCanvas");
  const banner = document.getElementById("detectionResultBanner");
  const detailsEl = document.getElementById("detectionResultDetails");

  showToast("Scanning camera view for belongings...", "info", 2000);

  let imageBase64 = null;
  if (cameraMediaStream && videoEl && videoEl.videoWidth) {
    try {
      const snapCanvas = document.createElement("canvas");
      snapCanvas.width = videoEl.videoWidth;
      snapCanvas.height = videoEl.videoHeight;
      const ctx = snapCanvas.getContext("2d");
      ctx.drawImage(videoEl, 0, 0, snapCanvas.width, snapCanvas.height);
      imageBase64 = snapCanvas.toDataURL("image/jpeg", 0.85);
    } catch (e) {
      console.warn("Snapshot capture warning:", e);
    }
  }

  try {
    const res = await Api.ai.detectObjects({
      imageBase64,
      location: selectedLocation
    });

    if (res && res.data) {
      const { detections, updated_objects, location_context } = res.data;

      // Draw spatial bounding boxes on canvas
      if (overlayCanvas) {
        overlayCanvas.width = videoEl ? (videoEl.clientWidth || 640) : 640;
        overlayCanvas.height = videoEl ? (videoEl.clientHeight || 480) : 480;
        const octx = overlayCanvas.getContext("2d");
        octx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

        detections.forEach(det => {
          // box_2d: [ymin, xmin, ymax, xmax] normalized or pixel coordinates
          const box = det.box_2d || [100, 150, 260, 380];
          const scaleY = overlayCanvas.height / 480;
          const scaleX = overlayCanvas.width / 640;

          const y = box[0] * scaleY;
          const x = box[1] * scaleX;
          const h = (box[2] - box[0]) * scaleY;
          const w = (box[3] - box[1]) * scaleX;

          // Box
          octx.strokeStyle = "#10B981";
          octx.lineWidth = 2.5;
          octx.strokeRect(x, y, w, h);

          // Label badge
          octx.fillStyle = "#10B981";
          octx.fillRect(x, y - 22, w, 22);
          octx.fillStyle = "#FFFFFF";
          octx.font = "bold 11px Inter, sans-serif";
          octx.fillText(`${det.label} (${Math.round(det.confidence * 100)}%)`, x + 6, y - 6);
        });
      }

      // Display detection banner
      if (banner && detailsEl) {
        const itemNames = updated_objects.map(o => `<strong>${escapeHtml(o.name)}</strong> (${Math.round(o.confidence * 100)}%)`).join(', ');
        detailsEl.innerHTML = `
          <div>Successfully recognized: ${itemNames}</div>
          <div style="font-size: 11px; margin-top: 3px; color: #047857;">
            Updated last-seen domestic location to: <strong>${escapeHtml(location_context)}</strong> • Added sighting to audit history.
          </div>
        `;
        banner.style.display = "block";
      }

      showToast(`Detected ${updated_objects.length} item(s) at ${selectedLocation}`, "success");

      // Auto refresh objects grid with updated last-seen locations
      await renderObjects();
    }
  } catch (err) {
    console.error("Object detection request error:", err);
    showToast(`Detection error: ${err.message}`, "error");
  }
}

// Setup Honest Camera Demonstration
function setupCameraDemo() {
  const startBtn = document.getElementById("startCameraBtn");
  const stopBtn = document.getElementById("stopCameraBtn");
  const videoEl = document.getElementById("cameraPreviewVideo");
  const placeholderEl = document.getElementById("cameraPlaceholderMsg");
  const statusEl = document.getElementById("cameraStatusBadge");

  if (!startBtn || !videoEl) return;

  startBtn.addEventListener("click", async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast("Camera API is not supported in this browser environment", "warning");
        return;
      }

      showToast("Requesting local camera access...", "info", 1500);
      cameraMediaStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });

      videoEl.srcObject = cameraMediaStream;
      videoEl.style.display = "block";
      if (placeholderEl) placeholderEl.style.display = "none";

      startBtn.style.display = "none";
      if (stopBtn) stopBtn.style.display = "inline-flex";

      if (statusEl) {
        statusEl.className = "badge badge-verified";
        statusEl.innerHTML = `<span class="badge-dot"></span> Camera Active (Preview Only)`;
      }

      showToast("Camera connected for live preview demonstration", "success");
    } catch (err) {
      console.warn("Camera access error:", err);
      let errorMsg = "Camera access was denied or device is unavailable.";
      if (err.name === "NotAllowedError") {
        errorMsg = "Camera permission was not granted by the browser.";
      } else if (err.name === "NotFoundError") {
        errorMsg = "No physical camera device was detected.";
      }

      if (placeholderEl) {
        placeholderEl.innerHTML = `
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--status-pending-text);"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
          <div style="font-size: var(--font-size-sm); font-weight: 500; color: #FFFFFF;">${errorMsg}</div>
          <div style="font-size: var(--font-size-xs); color: #A0A0A0; max-width: 360px;">
            Please enable camera permissions in your browser settings to scan household belongings with AI Object Recognition.
          </div>
        `;
      }

      showToast(errorMsg, "warning", 4000);
    }
  });

  if (stopBtn) {
    stopBtn.addEventListener("click", () => {
      stopCameraStream();
    });
  }
}

function stopCameraStream() {
  if (cameraMediaStream) {
    cameraMediaStream.getTracks().forEach(track => track.stop());
    cameraMediaStream = null;
  }

  const videoEl = document.getElementById("cameraPreviewVideo");
  const placeholderEl = document.getElementById("cameraPlaceholderMsg");
  const startBtn = document.getElementById("startCameraBtn");
  const stopBtn = document.getElementById("stopCameraBtn");
  const statusEl = document.getElementById("cameraStatusBadge");

  if (videoEl) {
    videoEl.srcObject = null;
    videoEl.style.display = "none";
  }

  if (placeholderEl) {
    placeholderEl.style.display = "flex";
    placeholderEl.innerHTML = `
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
      <div style="font-size: var(--font-size-sm); font-weight: 500;">Camera Preview Disconnected</div>
      <div style="font-size: var(--font-size-xs); color: #8E8E93;">Click "Request Camera Access" to test local stream permissions</div>
    `;
  }

  if (startBtn) startBtn.style.display = "inline-flex";
  if (stopBtn) stopBtn.style.display = "none";

  if (statusEl) {
    statusEl.className = "badge badge-neutral";
    statusEl.innerHTML = `<span class="badge-dot"></span> Camera Inactive`;
  }

  showToast("Camera stream stopped", "info");
}

// Render Tracked Objects Grid
async function renderObjects() {
  const container = document.getElementById("objectsGrid");
  const countBadge = document.getElementById("objectsTotalCount");
  if (!container) return;

  container.innerHTML = `
    <div style="grid-column: 1 / -1; padding: 30px; text-align: center; color: var(--text-muted); font-size: var(--font-size-sm);">
      Loading tracked belongings from database...
    </div>
  `;

  try {
    const [res, freqRes] = await Promise.all([
      Api.objects.getAll().catch(() => null),
      Api.objectContext.getFrequentLocations().catch(() => null)
    ]);

    if (freqRes && freqRes.data) {
      freqRes.data.forEach(item => {
        frequentLocationsCache[item.id] = item;
      });
    }

    if (res && res.data) {
      loadedObjectsCache = res.data;
      displayObjects(res.data, container, countBadge);
    }
  } catch (err) {
    console.warn("API unavailable, falling back to local objects store:", err.message);
    fallbackRenderObjects(container, countBadge);
  }
}

function displayObjects(objects, container, countBadge) {
  if (countBadge) {
    countBadge.textContent = `${objects.length} tracked items`;
  }

  if (objects.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h4 class="empty-state-title">No tracked objects</h4>
        <p class="empty-state-desc">Click "Track New Object" to register keys, glasses, or belongings.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = objects.map(obj => {
    const freqInfo = frequentLocationsCache[obj.id] || null;

    return `
      <div class="object-card" id="obj-${obj.id}">
        <div class="object-card-header">
          <div class="object-title-wrap">
            <div class="object-icon-box">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
            </div>
            <div>
              <h4 style="font-size: var(--font-size-base); font-weight: 600;">${escapeHtml(obj.object_name || obj.name)}</h4>
              <span style="font-size: var(--font-size-xs); color: var(--text-muted);">Last detected: ${escapeHtml(obj.last_seen_at || obj.lastDetected || '')}</span>
            </div>
          </div>
        </div>

        <!-- Phase 7 & 9: Three-Way Location Distinction -->
        <div style="margin: 8px 0; display: flex; flex-direction: column; gap: 4px; font-size: 11px;">
          <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 4px; padding: 5px 8px; color: #334155;">
            <strong>Last Recorded:</strong> ${escapeHtml(obj.current_location || obj.location || 'None')}
          </div>
          <div style="background: #EFF6FF; border: 1px solid #BFDBFE; border-radius: 4px; padding: 5px 8px; color: #1E40AF;">
            <strong>Most Frequent:</strong> ${escapeHtml(freqInfo ? freqInfo.most_frequent_location : 'Calculating...')}
            ${freqInfo && freqInfo.observation_count ? `<span style="font-size: 10px; color: #2563EB;">(${freqInfo.observation_count} sightings)</span>` : ''}
          </div>
        </div>

        <div style="font-size: var(--font-size-xs); color: var(--text-secondary); margin-top: auto;">
          <strong>Routine Note:</strong> ${escapeHtml(obj.reminders || "No active reminder")}
        </div>

        <div class="flex items-center justify-between" style="border-top: 1px solid var(--border-light); padding-top: var(--space-3); margin-top: var(--space-2); flex-wrap: wrap; gap: 4px;">
          <button class="btn btn-secondary btn-sm" onclick="viewObjectHistory(${obj.id})">
            History
          </button>
          <div class="flex items-center gap-2">
            <button class="btn btn-secondary btn-sm" onclick="openCorrectLocationModal(${obj.id})" title="Caregiver location correction">Correct</button>
            <button class="btn btn-secondary btn-sm" onclick="openUpdateLocationModal(${obj.id})">Update</button>
            <button class="btn-icon" title="Delete Tracked Object" onclick="handleDeleteObject(${obj.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function fallbackRenderObjects(container, countBadge) {
  const objects = DB.get("objects") || [];
  loadedObjectsCache = objects;
  displayObjects(objects, container, countBadge);
}

// Setup Object Forms (Add & Update Location)
function setupObjectForms() {
  const addForm = document.getElementById("addObjectForm");
  if (addForm) {
    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validateForm(addForm)) {
        showToast("Please provide required object details", "warning");
        return;
      }

      const name = document.getElementById("objectNameInput").value.trim();
      const location = document.getElementById("objectLocationInput").value.trim();
      const reminders = document.getElementById("objectReminderInput").value.trim();

      try {
        await Api.objects.create({
          object_name: name,
          current_location: location,
          reminders
        });
        showToast(`Tracked object "${name}" added`, "success");
        closeModal("addObjectModal");
        addForm.reset();
        renderObjects();
      } catch (err) {
        showToast(err.message || "Failed to add object", "danger");
      }
    });
  }

  const updateForm = document.getElementById("updateLocationForm");
  if (updateForm) {
    updateForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newLoc = document.getElementById("newLocationInput").value.trim();
      if (!newLoc) return;

      try {
        await Api.objects.update(currentObjectIdUnderAction, {
          current_location: newLoc,
          source_type: 'manual_entry'
        });
        showToast(`Location updated to "${newLoc}"`, "success");
        closeModal("updateLocationModal");
        updateForm.reset();
        currentObjectIdUnderAction = null;
        renderObjects();
      } catch (err) {
        showToast(err.message || "Failed to update location", "danger");
      }
    });
  }

  // Phase 7: Caregiver Location Correction Form
  const correctForm = document.getElementById("correctLocationForm");
  if (correctForm) {
    correctForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newLoc = document.getElementById("correctLocationInput").value.trim();
      const notes = document.getElementById("correctLocationNotes").value.trim();
      if (!newLoc) return;

      try {
        await Api.objectContext.correctLocation(currentObjectIdUnderAction, {
          newLocation: newLoc,
          notes
        });
        showToast(`Caregiver correction saved: "${newLoc}"`, "success");
        closeModal("correctLocationModal");
        correctForm.reset();
        currentObjectIdUnderAction = null;
        renderObjects();
      } catch (err) {
        showToast(err.message || "Failed to save correction", "danger");
      }
    });
  }
        showToast(err.message || "Failed to update location", "danger");
      }
    });
  }
}

function openAddObjectModal() {
  const form = document.getElementById("addObjectForm");
  if (form) form.reset();
  openModal("addObjectModal");
}

function openUpdateLocationModal(id) {
  const obj = loadedObjectsCache.find(o => o.id == id);
  if (!obj) return;

  currentObjectIdUnderAction = id;
  document.getElementById("updateLocationObjName").textContent = obj.object_name || obj.name;
  document.getElementById("newLocationInput").value = obj.current_location || obj.location;
  openModal("updateLocationModal");
}

function openCorrectLocationModal(id) {
  const obj = loadedObjectsCache.find(o => o.id == id);
  if (!obj) return;

  currentObjectIdUnderAction = id;
  document.getElementById("correctLocationObjName").textContent = obj.object_name || obj.name;
  document.getElementById("correctLocationInput").value = obj.current_location || obj.location;
  document.getElementById("correctLocationNotes").value = "";
  openModal("correctLocationModal");
}

async function viewObjectHistory(id) {
  const obj = loadedObjectsCache.find(o => o.id == id);
  if (!obj) return;

  document.getElementById("historyObjectName").textContent = obj.object_name || obj.name;
  const listEl = document.getElementById("objectHistoryList");
  listEl.innerHTML = `<div style="padding: 15px; text-align: center; color: var(--text-muted);">Fetching location history...</div>`;
  openModal("objectHistoryModal");

  try {
    const res = await Api.objects.getHistory(id);
    const history = res && res.data ? res.data : [];

    if (history.length === 0) {
      listEl.innerHTML = `<div style="padding: 15px; color: var(--text-muted);">No location history logged yet.</div>`;
      return;
    }

    listEl.innerHTML = history.map(item => `
      <div class="card-list-item" style="padding: var(--space-3) 0;">
        <div>
          <div style="font-size: var(--font-size-sm); font-weight: 600; color: var(--text-primary);">${escapeHtml(item.location)}</div>
          <div style="font-size: var(--font-size-xs); color: var(--text-muted);">${escapeHtml(item.recorded_at)} • Source: ${escapeHtml(item.source_type)}</div>
        </div>
        <span class="badge badge-neutral" style="font-size: 11px;">Recorded</span>
      </div>
    `).join("");
  } catch (err) {
    listEl.innerHTML = `<div style="padding: 15px; color: var(--status-danger-text);">Could not load history.</div>`;
  }
}

function handleDeleteObject(id) {
  const obj = loadedObjectsCache.find(o => o.id == id);
  if (!obj) return;

  confirmAction({
    title: "Remove Tracked Object",
    message: `Stop tracking "${obj.object_name || obj.name}" in Masthishq?`,
    confirmText: "Remove Object",
    isDanger: true,
    onConfirm: async () => {
      try {
        await Api.objects.delete(id);
        showToast(`Removed "${obj.object_name || obj.name}"`, "info");
        renderObjects();
      } catch (err) {
        showToast(err.message || "Failed to remove object", "danger");
      }
    }
  });
}
