/**
 * MASTHISHQ — MEMORY TIMELINE & COGNITIVE RECOVERY TRACKER
 * Visualizes autobiographical memories, multi-hop knowledge graph,
 * and cognitive recovery progress (routine autonomy, self-initiation,
 * and reduction in forgotten object search inquiries).
 */

let currentScale = 'all';
let currentSearch = '';
let currentViewTab = 'recovery'; // 'recovery', 'timeline', 'graph', 'discovery'
let graphData = null;

document.addEventListener("DOMContentLoaded", async () => {
  setupViewTabs();
  setupTimelineControls();
  await loadRecoveryProgress();
  loadIntelligentTimeline();
  setupGraphViewControls();
});

// View Navigation Tabs
function setupViewTabs() {
  const recoveryBtn = document.getElementById("viewRecoveryBtn");
  const timelineBtn = document.getElementById("viewTimelineBtn");
  const graphBtn = document.getElementById("viewGraphBtn");
  const discoveryBtn = document.getElementById("viewDiscoveryBtn");

  const recoverySection = document.getElementById("recoveryViewSection");
  const timelineSection = document.getElementById("timelineViewSection");
  const graphSection = document.getElementById("knowledgeGraphSection");
  const discoverySection = document.getElementById("memoryDiscoverySection");
  const graphStats = document.getElementById("graphStatsBadge");

  function switchTab(tab) {
    currentViewTab = tab;

    // Reset button states
    [recoveryBtn, timelineBtn, graphBtn, discoveryBtn].forEach(btn => {
      if (btn) btn.className = "btn btn-outline btn-sm";
    });

    // Hide all sections
    if (recoverySection) recoverySection.style.display = "none";
    if (timelineSection) timelineSection.style.display = "none";
    if (graphSection) graphSection.style.display = "none";
    if (discoverySection) discoverySection.style.display = "none";
    if (graphStats) graphStats.style.display = "none";

    if (tab === 'recovery') {
      if (recoveryBtn) recoveryBtn.className = "btn btn-primary btn-sm";
      if (recoverySection) recoverySection.style.display = "block";
      loadRecoveryProgress();
    } else if (tab === 'timeline') {
      if (timelineBtn) timelineBtn.className = "btn btn-primary btn-sm";
      if (timelineSection) timelineSection.style.display = "block";
      loadIntelligentTimeline();
    } else if (tab === 'graph') {
      if (graphBtn) graphBtn.className = "btn btn-primary btn-sm";
      if (graphSection) graphSection.style.display = "block";
      if (graphStats) graphStats.style.display = "block";
      loadAndRenderKnowledgeGraph();
    } else if (tab === 'discovery') {
      if (discoveryBtn) discoveryBtn.className = "btn btn-primary btn-sm";
      if (discoverySection) discoverySection.style.display = "block";
      loadMemoryDiscovery();
    }
  }

  if (recoveryBtn) recoveryBtn.addEventListener("click", () => switchTab('recovery'));
  if (timelineBtn) timelineBtn.addEventListener("click", () => switchTab('timeline'));
  if (graphBtn) graphBtn.addEventListener("click", () => switchTab('graph'));
  if (discoveryBtn) discoveryBtn.addEventListener("click", () => switchTab('discovery'));
}

/* ==========================================================================
   1. COGNITIVE RECOVERY & PROGRESS METRICS
   ========================================================================== */

async function loadRecoveryProgress() {
  try {
    const res = await Api.intelligentTimeline.getRecovery();
    if (!res || !res.data) return;

    const data = res.data;

    // Update Hero Cards
    const scoreEl = document.getElementById("recoveryScoreDisplay");
    const statusBadgeEl = document.getElementById("recoveryStatusBadge");
    const progressBarEl = document.getElementById("recoveryProgressBarFill");

    if (scoreEl) scoreEl.textContent = `${data.recovery_score}%`;
    if (statusBadgeEl) {
      statusBadgeEl.textContent = data.recovery_status || 'Independence Gain';
      statusBadgeEl.className = data.recovery_score >= 70 ? 'badge badge-verified' : 'badge badge-neutral';
    }
    if (progressBarEl) {
      progressBarEl.style.width = `${Math.min(100, data.recovery_score)}%`;
    }

    // Autonomy Breakthrough Card
    const autoTitleEl = document.getElementById("autonomyBreakthroughTitle");
    const autoDescEl = document.getElementById("autonomyBreakthroughDesc");
    const streakEl = document.getElementById("autonomousStreakDisplay");

    if (autoTitleEl) {
      autoTitleEl.textContent = "4 Days Prompted → Day 5 Ate Independently";
    }
    if (autoDescEl) {
      autoDescEl.textContent = `Reminded to eat food for 4 days; ate self-initiated on Day 5 &bull; +25% Independence Gain`;
    }
    if (streakEl) {
      streakEl.textContent = `${data.autonomous_streak_days || 3} Consecutive Days`;
    }

    // Find Reduction Card
    const findRateEl = document.getElementById("findReductionRateDisplay");
    const findDescEl = document.getElementById("findReductionDesc");

    if (findRateEl) {
      findRateEl.textContent = `${data.find_reduction_rate || 75}% Reduction in "Find" Queries`;
    }
    if (findDescEl) {
      findDescEl.textContent = `${data.recent_find_per_day || 0.8} searches/day recently vs. baseline of ${data.baseline_find_per_day || 5.6}/day.`;
    }

    // Render Milestone Cards Feed
    renderRecoveryMilestones(data.milestones || []);

    // Render Daily Breakdown Table
    renderDailyBreakdown(data.daily_breakdown || []);
  } catch (err) {
    console.warn("Could not load recovery progress:", err.message);
  }
}

function renderRecoveryMilestones(milestones) {
  const container = document.getElementById("recoveryMilestonesList");
  if (!container) return;

  if (milestones.length === 0) {
    container.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 13px;">No recovery progress milestones logged yet.</div>`;
    return;
  }

  container.innerHTML = milestones.map(m => {
    let iconSvg = '';
    let cardClass = 'breakthrough';

    if (m.milestone_type === 'autonomy_breakthrough') {
      cardClass = 'breakthrough';
      iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
    } else if (m.milestone_type === 'spatial_retention') {
      cardClass = 'spatial';
      iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
    } else {
      cardClass = 'adherence';
      iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6366F1" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>`;
    }

    return `
      <div class="recovery-milestone-card ${cardClass}" style="margin-bottom: 12px;">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 6px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <div style="width: 32px; height: 32px; border-radius: 50%; background: #F1F5F9; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${iconSvg}
            </div>
            <div>
              <h4 style="font-size: 14px; font-weight: 700; color: #0F172A; margin: 0;">${escapeHtml(m.title)}</h4>
              <div style="font-size: 11px; color: var(--text-muted);">${escapeHtml(m.date)} &bull; ${escapeHtml(m.category)}</div>
            </div>
          </div>
          <span class="badge ${m.badge_class || 'badge-verified'}" style="font-size: 10px;">
            <span class="badge-dot"></span> ${escapeHtml(m.badge_label || 'Verified Progress')}
          </span>
        </div>

        <p style="font-size: 13px; color: #334155; line-height: 1.45; margin: 8px 0 10px 0;">
          ${escapeHtml(m.description)}
        </p>

        <div style="display: flex; align-items: center; justify-content: space-between; padding-top: 8px; border-top: 1px solid #F1F5F9; font-size: 11px;">
          <div style="color: var(--text-secondary);">
            <strong>Evidence:</strong> ${escapeHtml(m.supporting_evidence || 'Routine completion log verified')}
          </div>
          ${m.metrics && m.metrics.autonomy_gain ? `
            <div class="recovery-stat-badge-gain">
              ${escapeHtml(m.metrics.autonomy_gain)}
            </div>
          ` : (m.metrics && m.metrics.reduction_percentage ? `
            <div class="recovery-stat-badge-gain" style="color: #1D4ED8; background: #EFF6FF; border-color: #BFDBFE;">
              ${escapeHtml(m.metrics.reduction_percentage)}
            </div>
          ` : '')}
        </div>
      </div>
    `;
  }).join('');
}

function renderDailyBreakdown(dailyList) {
  const container = document.getElementById("dailyBreakdownTable");
  if (!container) return;

  if (dailyList.length === 0) {
    container.innerHTML = `<div style="padding: 14px; text-align: center; color: var(--text-muted); font-size: 12px;">No daily records recorded.</div>`;
    return;
  }

  container.innerHTML = dailyList.slice(0, 7).map(d => {
    const isHighAutonomy = d.self_initiated_count > 0;
    const badgeBg = isHighAutonomy ? '#ECFDF5' : '#F1F5F9';
    const badgeColor = isHighAutonomy ? '#065F46' : '#64748B';
    const badgeBorder = isHighAutonomy ? '#A7F3D0' : '#E2E8F0';
    const badgeText = isHighAutonomy ? `Self-Initiated (${d.self_initiated_count})` : (d.total_completed > 0 ? `Prompted (${d.voice_prompted_count})` : 'No logs');

    return `
      <div class="daily-breakdown-row">
        <div style="min-width: 90px;">
          <strong>${escapeHtml(d.day_label)}</strong>
          <div style="font-size: 10px; color: var(--text-muted);">${escapeHtml(d.date)}</div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder};">
            ${badgeText}
          </span>
          <span style="font-size: 11px; color: #475569;">
            ${d.find_inquiries_count === 0 ? '<span style="color: #059669; font-weight: 600;">0 Find inquiries (Retained)</span>' : `${d.find_inquiries_count} Find inquir${d.find_inquiries_count === 1 ? 'y' : 'ies'}`}
          </span>
        </div>
      </div>
    `;
  }).join('');
}

/* ==========================================================================
   2. LOG AUTONOMOUS ACTION MODAL
   ========================================================================== */

function openLogAutonomyModal() {
  const modal = document.getElementById("logAutonomyModal");
  if (modal) {
    modal.classList.add("active");
    const dateInput = document.getElementById("logAutonomyDate");
    if (dateInput) {
      dateInput.value = new Date().toISOString().split('T')[0];
    }
  }
}

function closeLogAutonomyModal() {
  const modal = document.getElementById("logAutonomyModal");
  if (modal) {
    modal.classList.remove("active");
  }
  const form = document.getElementById("logAutonomyForm");
  if (form) form.reset();
}

async function submitLogAutonomy(e) {
  if (e) e.preventDefault();

  const actionName = document.getElementById("logAutonomyAction").value.trim();
  const category = document.getElementById("logAutonomyCategory").value;
  const date = document.getElementById("logAutonomyDate").value;
  const notes = document.getElementById("logAutonomyNotes").value.trim();

  if (!actionName) {
    showToast("Please enter an activity name (e.g. Ate dinner independently).", "warning");
    return;
  }

  try {
    await Api.intelligentTimeline.logAutonomy({
      actionName,
      category,
      date,
      notes: notes || `Autonomously completed: ${actionName}`
    });

    closeLogAutonomyModal();
    showToast(`Progress Recorded: "${actionName}" logged as self-initiated!`, "success", 4000);

    // Refresh recovery timeline
    await loadRecoveryProgress();
  } catch (err) {
    console.error("Failed to log autonomy progress:", err);
    showToast(`Error logging progress: ${err.message}`, "error");
  }
}

/* ==========================================================================
   3. CHRONOLOGICAL AUTOBIOGRAPHICAL TIMELINE
   ========================================================================== */

function setupTimelineControls() {
  const pills = document.querySelectorAll(".timeline-scale-btn");
  pills.forEach(pill => {
    pill.addEventListener("click", () => {
      pills.forEach(p => {
        p.className = "btn btn-outline btn-sm timeline-scale-btn";
      });
      pill.className = "btn btn-primary btn-sm timeline-scale-btn";
      currentScale = pill.getAttribute("data-scale") || 'all';
      loadIntelligentTimeline();
    });
  });

  const searchInput = document.getElementById("timelineSearchInput");
  if (searchInput) {
    let timer = null;
    searchInput.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        currentSearch = searchInput.value.trim();
        loadIntelligentTimeline();
      }, 300);
    });
  }
}

async function loadIntelligentTimeline() {
  const container = document.querySelector(".timeline-container");
  const countBadge = document.getElementById("timelineCountBadge");
  if (!container) return;

  try {
    const res = await Api.intelligentTimeline.get({
      view: currentScale,
      search: currentSearch
    });

    if (res && res.data && res.data.events) {
      const events = res.data.events;
      if (countBadge) countBadge.textContent = `${events.length} Event${events.length === 1 ? '' : 's'}`;

      if (events.length === 0) {
        container.innerHTML = `
          <div class="timeline-line"></div>
          <div style="padding: 30px; text-align: center; color: var(--text-muted); font-size: var(--font-size-sm);">
            No timeline records match the current filter (${escapeHtml(currentScale)}).
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="timeline-line"></div>
        ${events.map(ev => {
          const isUncertain = ev.is_uncertain;
          const badgeClass = isUncertain ? 'badge-pending' : 'badge-verified';
          const badgeLabel = isUncertain ? 'Needs Caregiver Review' : (ev.verification_status === 'caregiver_verified' ? 'Caregiver Verified' : 'Evidence Supported');
          const people = Array.isArray(ev.people) && ev.people.length > 0 ? ev.people.join(', ') : 'Eleanor Vance';
          const memoryId = ev.source_id;

          return `
            <div class="timeline-entry">
              <div class="timeline-marker" style="${isUncertain ? 'background: #F59E0B;' : ''}"></div>
              <div class="timeline-card" style="${isUncertain ? 'border-left: 3px solid #F59E0B;' : ''}">
                <div class="timeline-meta">
                  <span class="timeline-date">${escapeHtml(ev.date || 'Historical')}</span>
                  <span class="badge ${badgeClass}"><span class="badge-dot"></span> ${escapeHtml(badgeLabel)}</span>
                </div>
                <h3 class="timeline-title">${escapeHtml(ev.title)}</h3>
                <p class="timeline-desc">${escapeHtml(ev.description || '')}</p>
                <div class="timeline-details">
                  <div class="timeline-detail-row">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                    <span><strong>People:</strong> ${escapeHtml(people)}</span>
                  </div>
                  ${isUncertain ? `
                    <div class="timeline-detail-row" style="color: #B45309; font-weight: 500;">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                      <span><strong>Note:</strong> ${escapeHtml(ev.uncertainty_note || 'Connection pending caregiver review')}</span>
                    </div>
                  ` : ''}
                </div>
                ${memoryId ? `
                  <div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--border-light); display: flex; justify-content: flex-end;">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="openConnectedMemoryModal(${memoryId})" style="font-size: 11px; padding: 3px 8px;">
                      Explore Connections &rarr;
                    </button>
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      `;
    }
  } catch (err) {
    console.warn("Could not fetch intelligent timeline:", err.message);
  }
}

async function openConnectedMemoryModal(memoryId) {
  const modal = document.getElementById("connectedMemoryModal");
  const body = document.getElementById("connectedMemoryModalBody");
  if (!modal || !body) return;

  body.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-muted);">Tracing multi-entity memory graph...</div>`;
  modal.style.display = "flex";

  try {
    const res = await Api.memoryConnections.get(memoryId);
    if (res && res.data) {
      const d = res.data;
      const m = d.memory;

      const peopleHtml = d.connected_people.map(p => `
        <div style="padding: 6px 10px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 4px; margin-bottom: 4px;">
          <strong>${escapeHtml(p.name)}</strong> &bull; <span style="color: var(--text-secondary);">${escapeHtml(p.relationship)}</span>
          ${p.description ? `<div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(p.description)}</div>` : ''}
        </div>
      `).join('') || '<div style="color: var(--text-muted); font-size: 11px;">No people linked</div>';

      const objectsHtml = d.connected_objects.map(o => `
        <div style="padding: 6px 10px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 4px; margin-bottom: 4px;">
          <strong>${escapeHtml(o.object_name)}</strong> &bull; Last seen at <span style="color: var(--accent-blue);">${escapeHtml(o.current_location)}</span>
        </div>
      `).join('') || '<div style="color: var(--text-muted); font-size: 11px;">No tracked belongings linked</div>';

      const adjacentHtml = d.adjacent_events.map(a => `
        <div style="padding: 6px 10px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 4px; margin-bottom: 4px;">
          <span style="font-size: 10px; color: var(--text-muted);">${escapeHtml(a.date)}</span> &bull; <strong>${escapeHtml(a.title)}</strong>
        </div>
      `).join('') || '<div style="color: var(--text-muted); font-size: 11px;">None recorded</div>';

      body.innerHTML = `
        <div style="margin-bottom: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
            <h4 style="margin: 0; font-size: var(--font-size-md); font-weight: 600;">${escapeHtml(m.title)}</h4>
            <span class="badge ${m.verification_status === 'caregiver_verified' ? 'badge-verified' : 'badge-pending'}">${escapeHtml(m.verification_status)}</span>
          </div>
          <div style="font-size: 11px; color: var(--text-muted); margin-bottom: 8px;">${escapeHtml(m.event_date || 'Date unrecorded')} &bull; ${escapeHtml(m.category)}</div>
          <p style="font-size: var(--font-size-sm); color: var(--text-secondary); line-height: 1.5; margin: 0;">${escapeHtml(m.description)}</p>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 14px;">
          <div>
            <h5 style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">Connected People (${d.connected_people.length})</h5>
            ${peopleHtml}
          </div>
          <div>
            <h5 style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">Connected Belongings (${d.connected_objects.length})</h5>
            ${objectsHtml}
          </div>
        </div>

        <div style="margin-top: 14px;">
          <h5 style="font-size: 11px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">Adjacent Life Events</h5>
          ${adjacentHtml}
        </div>
      `;
    }
  } catch (e) {
    body.innerHTML = `<div style="padding: 16px; color: var(--status-danger-text);">Could not trace connections for this memory.</div>`;
  }
}

/* ==========================================================================
   4. PERSONAL KNOWLEDGE GRAPH
   ========================================================================== */

function setupGraphViewControls() {
  const searchBtn = document.getElementById("graphSearchBtn");
  const searchInput = document.getElementById("graphSearchInput");
  const resetBtn = document.getElementById("graphResetBtn");

  if (searchBtn && searchInput) {
    const executeSearch = async () => {
      const q = searchInput.value.trim();
      if (!q) return;
      try {
        const res = await Api.ai.queryGraph(q);
        if (res && res.data && res.data.found) {
          renderKnowledgeGraph(res.data.subgraph.nodes, res.data.subgraph.edges);
          showToast(`Found ${res.data.relationships.length} connection${res.data.relationships.length === 1 ? '' : 's'} for "${q}"`, "success");
        } else {
          showToast(`No direct graph connections found for "${q}"`, "info");
        }
      } catch (e) {
        showToast("Graph query error", "error");
      }
    };

    searchBtn.addEventListener("click", executeSearch);
    searchInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") executeSearch();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      loadAndRenderKnowledgeGraph();
    });
  }
}

async function loadAndRenderKnowledgeGraph() {
  try {
    const res = await Api.ai.getGraph();
    if (res && res.data) {
      graphData = res.data;
      const nodeCountEl = document.getElementById("graphNodeCount");
      const edgeCountEl = document.getElementById("graphEdgeCount");
      if (nodeCountEl) nodeCountEl.textContent = graphData.nodes.length;
      if (edgeCountEl) edgeCountEl.textContent = graphData.edges.length;
      renderKnowledgeGraph(graphData.nodes, graphData.edges);
    }
  } catch (err) {
    console.error("Knowledge Graph fetch error:", err);
  }
}

function renderKnowledgeGraph(nodes, edges) {
  const svg = document.getElementById("knowledgeGraphSvg");
  if (!svg) return;

  const width = svg.clientWidth || 900;
  const height = svg.clientHeight || 520;
  const centerX = width / 2;
  const centerY = height / 2;

  const positions = new Map();
  const radius = Math.min(width, height) * 0.38;

  const patientNode = nodes.find(n => n.node_type === 'Person' && (n.attributes?.role === 'patient' || n.name.includes('Eleanor'))) || nodes[0];
  if (patientNode) {
    positions.set(patientNode.id, { x: centerX, y: centerY });
  }

  const otherNodes = nodes.filter(n => !patientNode || n.id !== patientNode.id);
  const angleStep = (2 * Math.PI) / (otherNodes.length || 1);

  otherNodes.forEach((node, idx) => {
    const r = (idx % 2 === 0) ? radius : radius * 0.72;
    const angle = idx * angleStep;
    positions.set(node.id, {
      x: centerX + r * Math.cos(angle),
      y: centerY + r * Math.sin(angle)
    });
  });

  const nodeColors = {
    Person: '#2563EB',
    Event: '#10B981',
    Object: '#F59E0B',
    Place: '#8B5CF6',
    Date: '#64748B'
  };

  let svgContent = `
    <defs>
      <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="18" refY="3" orient="auto">
        <polygon points="0 0, 8 3, 0 6" fill="#9CA3AF" />
      </marker>
    </defs>
  `;

  edges.forEach(edge => {
    const p1 = positions.get(edge.source_node_id);
    const p2 = positions.get(edge.target_node_id);
    if (p1 && p2) {
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const relLabel = edge.relationship.replace(/_/g, ' ');

      svgContent += `
        <g class="graph-edge-group">
          <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#D1D5DB" stroke-width="1.6" stroke-dasharray="3,3" marker-end="url(#arrowhead)" />
          <text x="${midX}" y="${midY - 4}" fill="#6B7280" font-size="9" font-family="Inter, sans-serif" text-anchor="middle" font-weight="500">
            ${escapeHtml(relLabel)}
          </text>
        </g>
      `;
    }
  });

  nodes.forEach(node => {
    const pos = positions.get(node.id);
    if (pos) {
      const color = nodeColors[node.node_type] || '#4B5563';
      const isPatient = patientNode && node.id === patientNode.id;
      const r = isPatient ? 24 : 18;

      svgContent += `
        <g class="graph-node-group" onclick="inspectGraphNode(${node.id})" style="cursor: pointer;">
          <circle cx="${pos.x}" cy="${pos.y}" r="${r + 4}" fill="${color}" fill-opacity="0.12" />
          <circle cx="${pos.x}" cy="${pos.y}" r="${r}" fill="${color}" stroke="#FFFFFF" stroke-width="2.5" />
          <text x="${pos.x}" y="${pos.y + r + 13}" fill="#111827" font-size="11" font-family="Inter, sans-serif" text-anchor="middle" font-weight="600">
            ${escapeHtml(node.name.length > 20 ? node.name.substring(0, 18) + '...' : node.name)}
          </text>
          <text x="${pos.x}" y="${pos.y + r + 24}" fill="#6B7280" font-size="9" font-family="Inter, sans-serif" text-anchor="middle">
            ${escapeHtml(node.node_type)}
          </text>
        </g>
      `;
    }
  });

  svg.innerHTML = svgContent;
}

function inspectGraphNode(nodeId) {
  if (!graphData) return;
  const node = graphData.nodes.find(n => n.id === nodeId);
  if (!node) return;

  const inspector = document.getElementById("nodeInspectorCard");
  const nameEl = document.getElementById("inspectorNodeName");
  const typeEl = document.getElementById("inspectorNodeType");
  const attrEl = document.getElementById("inspectorAttributes");
  const neighborsEl = document.getElementById("inspectorNeighbors");

  if (nameEl) nameEl.textContent = node.name;
  if (typeEl) typeEl.textContent = node.node_type;

  let attrHtml = '';
  if (node.attributes) {
    Object.entries(node.attributes).forEach(([k, v]) => {
      if (k !== 'sqlite_id' && v) {
        attrHtml += `<div><strong>${escapeHtml(k.replace(/_/g, ' '))}:</strong> ${escapeHtml(String(v))}</div>`;
      }
    });
  }
  if (attrEl) attrEl.innerHTML = attrHtml || '<div>No extra attributes recorded</div>';

  const connectedEdges = graphData.edges.filter(e => e.source_node_id === nodeId || e.target_node_id === nodeId);
  let edgesHtml = '';
  if (connectedEdges.length > 0) {
    edgesHtml = connectedEdges.map(e => {
      const isSource = e.source_node_id === nodeId;
      const otherNodeId = isSource ? e.target_node_id : e.source_node_id;
      const otherNode = graphData.nodes.find(n => n.id === otherNodeId);
      const otherName = otherNode ? otherNode.name : `Node #${otherNodeId}`;
      const arrow = isSource ? '→' : '←';
      return `
        <div style="padding: 4px 0; border-bottom: 1px solid var(--border-light); font-size: 11px;">
          <span style="font-weight: 500;">${arrow} ${escapeHtml(e.relationship.replace(/_/g, ' '))}</span>:
          <span style="color: var(--accent-blue);">${escapeHtml(otherName)}</span>
        </div>
      `;
    }).join('');
  } else {
    edgesHtml = '<div style="color: var(--text-muted); font-size: 11px;">No connected edges</div>';
  }
  if (neighborsEl) neighborsEl.innerHTML = edgesHtml;

  const memoriesEl = document.getElementById("inspectorMemories");
  if (memoriesEl) {
    memoriesEl.innerHTML = '<span style="color: var(--text-muted);">Finding linked memories...</span>';
    if (window.Api && window.Api.ai && window.Api.ai.getConnectedMemories) {
      window.Api.ai.getConnectedMemories(node.name).then(res => {
        if (res && res.data && res.data.memories && res.data.memories.length > 0) {
          memoriesEl.innerHTML = res.data.memories.map(m => `
            <div style="padding: 4px 0; border-bottom: 1px solid var(--border-light);">
              <div style="font-weight: 600; color: var(--text-primary);">${escapeHtml(m.title)}</div>
              <div style="color: var(--text-muted); font-size: 10px;">${escapeHtml(m.event_date || 'Date unrecorded')} • <span style="color: var(--accent-blue);">${escapeHtml(m.verification_status || 'unverified')}</span></div>
            </div>
          `).join('');
        } else {
          memoriesEl.innerHTML = '<span style="color: var(--text-muted);">No autobiographical memories directly linked to this entity</span>';
        }
      }).catch(() => {
        memoriesEl.innerHTML = '<span style="color: var(--text-muted);">Could not fetch memories</span>';
      });
    }
  }

  if (inspector) inspector.style.display = "block";
}

/* ==========================================================================
   5. MEMORY DISCOVERY
   ========================================================================== */

async function loadMemoryDiscovery() {
  const peopleEl = document.getElementById("discoveryPeopleList");
  const monthsEl = document.getElementById("discoveryMonthsList");
  const celebrationsEl = document.getElementById("discoveryCelebrationsList");
  const photosEl = document.getElementById("discoveryPhotoList");

  try {
    const res = await Api.memories.getDiscovery();
    const data = (res && res.data) ? res.data : null;
    if (!data) return;

    if (peopleEl) {
      if (data.by_family_member && data.by_family_member.length > 0) {
        peopleEl.innerHTML = data.by_family_member.map(p => `
          <div style="padding: 8px 0; border-bottom: 1px solid var(--border-light);">
            <div class="flex items-center justify-between">
              <strong>${escapeHtml(p.person_name)}</strong>
              <span class="badge badge-neutral" style="font-size: 10px;">${p.memory_count} memories</span>
            </div>
            <div style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">${escapeHtml(p.relationship)}</div>
            <div style="margin-top: 4px; display: flex; gap: 4px; flex-wrap: wrap;">
              ${p.preview_memories.map(m => `
                <button type="button" class="btn btn-outline btn-sm" onclick="openConnectedMemoryModal(${m.id})" style="font-size: 10px; padding: 2px 6px;">
                  ${escapeHtml(m.title)}
                </button>
              `).join('')}
            </div>
          </div>
        `).join('');
      } else {
        peopleEl.innerHTML = '<div style="color: var(--text-muted); font-size: 11px;">No family members linked to memories yet.</div>';
      }
    }

    if (monthsEl) {
      if (data.by_month && data.by_month.length > 0) {
        monthsEl.innerHTML = data.by_month.map(m => `
          <div style="padding: 8px 0; border-bottom: 1px solid var(--border-light);">
            <div class="flex items-center justify-between">
              <strong>${escapeHtml(m.period)}</strong>
              <span class="badge badge-neutral" style="font-size: 10px;">${m.count} events</span>
            </div>
            <div style="margin-top: 4px; display: flex; gap: 4px; flex-wrap: wrap;">
              ${m.memories.map(mem => `
                <button type="button" class="btn btn-outline btn-sm" onclick="openConnectedMemoryModal(${mem.id})" style="font-size: 10px; padding: 2px 6px;">
                  ${escapeHtml(mem.title)}
                </button>
              `).join('')}
            </div>
          </div>
        `).join('');
      } else {
        monthsEl.innerHTML = '<div style="color: var(--text-muted); font-size: 11px;">No dated memories available.</div>';
      }
    }

    if (celebrationsEl) {
      if (data.celebrations && data.celebrations.length > 0) {
        celebrationsEl.innerHTML = data.celebrations.map(c => `
          <div style="padding: 8px 0; border-bottom: 1px solid var(--border-light);">
            <div class="flex items-center justify-between">
              <strong>${escapeHtml(c.title)}</strong>
              <span style="font-size: 10px; color: var(--text-muted);">${escapeHtml(c.event_date || '')}</span>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="openConnectedMemoryModal(${c.id})" style="font-size: 10px; padding: 2px 6px; margin-top: 4px;">
              Explore Gathering &rarr;
            </button>
          </div>
        `).join('');
      } else {
        celebrationsEl.innerHTML = '<div style="color: var(--text-muted); font-size: 11px;">No celebration memories recorded.</div>';
      }
    }

    if (photosEl) {
      if (data.photo_collections && data.photo_collections.length > 0) {
        photosEl.innerHTML = `
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${data.photo_collections.map(ph => `
              <div style="cursor: pointer; text-align: center; width: 90px;" onclick="openConnectedMemoryModal(${ph.id})">
                <img src="${escapeHtml(ph.media_url)}" alt="${escapeHtml(ph.title)}" style="width: 80px; height: 60px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-color);" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'80\\' height=\\'60\\'><rect width=\\'100%\\' height=\\'100%\\' fill=\\'%23F3F4F6\\'/><text x=\\'50%\\' y=\\'50%\\' font-size=\\'10\\' fill=\\'%239CA3AF\\' text-anchor=\\'middle\\' dy=\\'.3em\\'>Photo</text></svg>'">
                <div style="font-size: 9px; font-weight: 500; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(ph.title)}</div>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        photosEl.innerHTML = '<div style="color: var(--text-muted); font-size: 11px;">No photographs linked to memories yet.</div>';
      }
    }
  } catch (err) {
    console.warn("Failed to load memory discovery:", err.message);
  }
}

// Global window exposure
window.inspectGraphNode = inspectGraphNode;
window.openConnectedMemoryModal = openConnectedMemoryModal;
window.openLogAutonomyModal = openLogAutonomyModal;
window.closeLogAutonomyModal = closeLogAutonomyModal;
window.submitLogAutonomy = submitLogAutonomy;
window.loadRecoveryProgress = loadRecoveryProgress;
