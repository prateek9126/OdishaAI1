/**
 * MASTHISHQ — FAMILY MEMORY TREE CLIENT
 * Interactive family relationship graph & grounded personal memory explorer.
 * Connected to SQLite backend REST APIs.
 */

let treeData = null;
let selectedMemberId = null;
let currentZoom = 1.0;
let panX = 0;
let panY = 0;
let isPanning = false;
let startX = 0;
let startY = 0;
let currentTab = 'memories';
let activeSearchQuery = '';

document.addEventListener('DOMContentLoaded', () => {
  // Check auth
  const token = Api.getToken();
  if (!token) {
    window.location.href = 'login.html';
    return;
  }

  setupEventListeners();
  setupZoomAndPan();
  loadFamilyTree();
  loadFamilyMeetings();
});

function setupEventListeners() {
  // Viewport resize adjusts connection lines
  window.addEventListener('resize', debounce(() => {
    if (treeData) drawConnectionLines();
  }, 150));

  // Search form submit
  const searchForm = document.getElementById('memberSearchForm');
  if (searchForm) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('memberSearchInput');
      if (input && input.value.trim() && selectedMemberId) {
        performMemberSearch(selectedMemberId, input.value.trim());
      }
    });
  }
}

/**
 * Setup smooth zoom and drag-to-pan in viewport
 */
function setupZoomAndPan() {
  const viewport = document.getElementById('treeViewport');
  const world = document.getElementById('treeWorld');
  if (!viewport || !world) return;

  viewport.addEventListener('mousedown', (e) => {
    // Only pan if clicking on empty viewport background
    if (e.target === viewport || e.target.classList.contains('tree-svg-overlay') || e.target.id === 'treeWorld' || e.target.classList.contains('tree-generation-row')) {
      isPanning = true;
      startX = e.clientX - panX;
      startY = e.clientY - panY;
      viewport.style.cursor = 'grabbing';
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (!isPanning) return;
    panX = e.clientX - startX;
    panY = e.clientY - startY;
    updateWorldTransform();
  });

  window.addEventListener('mouseup', () => {
    if (isPanning) {
      isPanning = false;
      viewport.style.cursor = 'grab';
    }
  });

  // Mouse wheel zoom
  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom(currentZoom * zoomFactor);
  }, { passive: false });
}

function updateWorldTransform() {
  const world = document.getElementById('treeWorld');
  if (world) {
    world.style.transform = `translate(${panX}px, ${panY}px) scale(${currentZoom})`;
  }
}

function setZoom(val) {
  currentZoom = Math.max(0.55, Math.min(1.85, val));
  updateWorldTransform();
  const zoomDisplay = document.getElementById('zoomLevelLabel');
  if (zoomDisplay) {
    zoomDisplay.textContent = `${Math.round(currentZoom * 100)}%`;
  }
}

function zoomIn() {
  setZoom(currentZoom + 0.15);
}

function zoomOut() {
  setZoom(currentZoom - 0.15);
}

function resetView() {
  currentZoom = 1.0;
  panX = 0;
  panY = 0;
  updateWorldTransform();
  const zoomDisplay = document.getElementById('zoomLevelLabel');
  if (zoomDisplay) zoomDisplay.textContent = '100%';
}

/**
 * Load complete family tree from backend API
 */
async function loadFamilyTree() {
  const loadingEl = document.getElementById('treeLoadingIndicator');
  const emptyEl = document.getElementById('treeEmptyState');
  const contentEl = document.getElementById('treeWorld');

  if (loadingEl) loadingEl.style.display = 'flex';
  if (emptyEl) emptyEl.style.display = 'none';

  try {
    const res = await Api.familyTree.getTree();
    treeData = res.data;

    if (loadingEl) loadingEl.style.display = 'none';

    if (!treeData || !treeData.members || treeData.members.length === 0) {
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }

    renderTreeGraph(treeData);

    // Auto-select first member (prefer Sarah Jenkins or first member)
    const preferredMember = treeData.members.find(m => m.name.toLowerCase().includes('sarah')) || treeData.members[0];
    if (preferredMember) {
      selectFamilyMember(preferredMember.id);
    }
  } catch (err) {
    console.error('Failed to load family tree:', err);
    if (loadingEl) loadingEl.style.display = 'none';
    if (emptyEl) {
      emptyEl.innerHTML = `
        <div class="tree-empty-state">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" style="margin-bottom: 8px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
          <div style="font-weight: 600; color: var(--text-primary); margin-bottom: 4px;">We couldn't load your family tree.</div>
          <div style="font-size: 11px; color: var(--text-secondary); margin-bottom: 12px;">Please check your connection and retry.</div>
          <button class="btn btn-secondary btn-sm" onclick="loadFamilyTree()">Retry</button>
        </div>
      `;
      emptyEl.style.display = 'block';
    }
  }
}

/**
 * Render generational rows & individual member node cards
 */
function renderTreeGraph(data) {
  const container = document.getElementById('treeGenerationsContainer');
  if (!container) return;

  container.innerHTML = '';

  const generationOrder = [-2, -1, 0, 1, 2];

  generationOrder.forEach(genKey => {
    const genInfo = data.generations[String(genKey)];
    if (!genInfo) return;

    // Only render generation row if it contains members (or is generation 0 patient row)
    const hasMembers = (genInfo.members && genInfo.members.length > 0) || (genKey === 0 && genInfo.patient_node);
    if (!hasMembers) return;

    const rowEl = document.createElement('div');
    rowEl.className = 'tree-generation-row';
    rowEl.setAttribute('data-generation', genKey);

    // Generation label pill
    const labelEl = document.createElement('div');
    labelEl.className = 'tree-generation-label';
    labelEl.textContent = genInfo.label;
    rowEl.appendChild(labelEl);

    // In generation 0, render patient self node first
    if (genKey === 0 && genInfo.patient_node) {
      const pNode = createPatientNodeCard(genInfo.patient_node);
      rowEl.appendChild(pNode);
    }

    // Render family member cards in this generation
    genInfo.members.forEach(member => {
      const nodeCard = createMemberNodeCard(member);
      rowEl.appendChild(nodeCard);
    });

    container.appendChild(rowEl);
  });

  // Draw relationship lines after DOM elements are in place
  setTimeout(() => {
    drawConnectionLines();
  }, 50);
}

/**
 * Resolve high-quality circular avatar image for any family member
 */
function getMemberAvatarUrl(m) {
  if (m.photo_url && m.photo_url.trim() !== '') {
    return m.photo_url;
  }
  const name = (m.name || '').toLowerCase();
  if (name.includes('eleanor')) return 'assets/avatars/eleanor_vance.svg';
  if (name.includes('sarah')) return 'assets/avatars/sarah_jenkins.svg';
  if (name.includes('leo')) return 'assets/avatars/leo_jenkins.svg';
  if (name.includes('marcus')) return 'assets/avatars/marcus_vance.svg';
  if (name.includes('oliver')) return 'assets/avatars/oliver_vance.svg';
  if (name.includes('arthur')) return 'assets/avatars/arthur_vance.svg';
  if (name.includes('clara')) return 'assets/avatars/clara_vance.svg';
  if (name.includes('george')) return 'assets/avatars/george_vance.svg';
  if (name.includes('miriam')) return 'assets/avatars/miriam_vance.svg';
  if (name.includes('rahul')) return 'assets/avatars/rahul.svg';

  const rel = (m.relationship || '').toLowerCase();
  const gen = m.generation;
  if (gen === -2 || rel.includes('grandparent') || rel.includes('grandfather')) return 'assets/avatars/george_vance.svg';
  if (rel.includes('grandmother')) return 'assets/avatars/clara_vance.svg';
  if (gen === -1 && (rel.includes('father') || rel.includes('uncle'))) return 'assets/avatars/arthur_vance.svg';
  if (gen === -1 && (rel.includes('mother') || rel.includes('aunt'))) return 'assets/avatars/clara_vance.svg';
  if (gen === 2 && (rel.includes('grandson') || rel.includes('boy'))) return 'assets/avatars/leo_jenkins.svg';
  if (gen === 2) return 'assets/avatars/rahul.svg';
  if (rel.includes('daughter') || rel.includes('sister') || rel.includes('wife')) return 'assets/avatars/sarah_jenkins.svg';
  if (rel.includes('son') || rel.includes('brother') || rel.includes('husband')) return 'assets/avatars/oliver_vance.svg';

  return 'assets/avatars/avatar_default.svg';
}

/**
 * Create DOM card for Patient Self Node
 */
function createPatientNodeCard(p) {
  const card = document.createElement('div');
  card.className = 'tree-node-card patient-node';
  card.id = `tree-node-0`;
  card.onclick = () => selectPatientSelf();

  const avatarUrl = p.photo_url || 'assets/avatars/eleanor_vance.svg';

  card.innerHTML = `
    <div class="tree-node-header">
      <div class="tree-node-avatar">
        <img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(p.name)}" onerror="this.onerror=null; this.src='assets/avatars/eleanor_vance.svg';">
        <span class="avatar-status-dot" title="Core Patient Record"></span>
      </div>
      <div class="tree-node-info">
        <div class="tree-node-name">${escapeHtml(p.name)}</div>
        <div class="tree-node-rel" style="color: #2563EB; font-weight: 600;">Patient (Self)</div>
      </div>
    </div>
    <div class="tree-node-footer">
      <span class="tree-node-count">Core Anchor</span>
      <span class="badge badge-verified" style="font-size: 8px; padding: 1px 4px;"><span class="badge-dot"></span> Verified</span>
    </div>
  `;

  return card;
}

/**
 * Create DOM card for a Family Member
 */
function createMemberNodeCard(m) {
  const card = document.createElement('div');
  card.className = `tree-node-card ${selectedMemberId === m.id ? 'selected' : ''}`;
  card.id = `tree-node-${m.id}`;
  card.onclick = () => selectFamilyMember(m.id);

  const avatarUrl = getMemberAvatarUrl(m);

  // Memory status indicators
  const totalMems = m.memory_counts ? m.memory_counts.total : 0;
  const verifiedMems = m.memory_counts ? m.memory_counts.verified : 0;
  const hasReview = m.memory_counts && m.memory_counts.needs_review > 0;

  let dotClass = 'unverified';
  let dotTitle = 'Unverified';
  let statusBadge = '<span class="status-indicator status-unverified"></span>';

  if (hasReview) {
    dotClass = 'pending';
    dotTitle = 'Needs Review';
    statusBadge = '<span class="status-indicator status-pending" title="Needs review"></span>';
  } else if (verifiedMems > 0 || m.verification_status === 'caregiver_verified') {
    dotClass = 'verified';
    dotTitle = 'Caregiver Verified';
    statusBadge = '<span class="status-indicator status-verified" title="Verified records"></span>';
  }

  card.innerHTML = `
    <div class="tree-node-header">
      <div class="tree-node-avatar">
        <img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(m.name)}" onerror="this.onerror=null; this.src='assets/avatars/avatar_default.svg';">
        <span class="avatar-status-dot ${dotClass}" title="${dotTitle}"></span>
      </div>
      <div class="tree-node-info">
        <div class="tree-node-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</div>
        <div class="tree-node-rel" title="${escapeHtml(m.relationship)}">${escapeHtml(m.relationship)}</div>
      </div>
    </div>
    <div class="tree-node-footer">
      <span class="tree-node-count">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
        ${totalMems} ${totalMems === 1 ? 'memory' : 'memories'}
      </span>
      <span class="tree-node-status">
        ${statusBadge}
        <span style="font-size: 9px; color: var(--text-muted); font-weight: 500;">${verifiedMems} verified</span>
      </span>
    </div>
  `;

  return card;
}

/**
 * Draw relationship lines connecting family nodes in the SVG overlay
 */
function drawConnectionLines() {
  const svg = document.getElementById('treeSvgOverlay');
  const world = document.getElementById('treeWorld');
  if (!svg || !world || !treeData) return;

  const worldRect = world.getBoundingClientRect();
  svg.setAttribute('width', world.scrollWidth || 1200);
  svg.setAttribute('height', world.scrollHeight || 800);
  svg.innerHTML = '';

  const relationships = treeData.relationships || [];

  relationships.forEach(rel => {
    const idA = rel.person_id_a;
    const idB = rel.person_id_b;

    const elA = document.getElementById(`tree-node-${idA}`);
    const elB = document.getElementById(`tree-node-${idB}`);

    if (elA && elB) {
      const rectA = elA.getBoundingClientRect();
      const rectB = elB.getBoundingClientRect();

      // Calculate relative center coordinates in world space (unscaled by zoom)
      const x1 = (rectA.left + rectA.width / 2 - worldRect.left) / currentZoom;
      const y1 = (rectA.top + rectA.height / 2 - worldRect.top) / currentZoom;
      const x2 = (rectB.left + rectB.width / 2 - worldRect.left) / currentZoom;
      const y2 = (rectB.top + rectB.height / 2 - worldRect.top) / currentZoom;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

      // Subtle smooth bezier curve between nodes
      const midY = (y1 + y2) / 2;
      const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

      path.setAttribute('d', d);
      const isConnectedToSelected = selectedMemberId !== null && (idA === selectedMemberId || idB === selectedMemberId);
      path.setAttribute('class', `tree-link-line ${isConnectedToSelected ? 'active' : ''}`);

      svg.appendChild(path);
    }
  });
}

/**
 * Select a family member and load their detailed profile in right panel
 */
async function selectFamilyMember(personId) {
  selectedMemberId = personId;

  // Highlight selected node card in tree
  document.querySelectorAll('.tree-node-card').forEach(el => {
    el.classList.remove('selected');
  });
  const targetCard = document.getElementById(`tree-node-${personId}`);
  if (targetCard) targetCard.classList.add('selected');

  // Re-draw connection lines to highlight connected edges
  drawConnectionLines();

  // Reset search state
  activeSearchQuery = '';
  const searchInput = document.getElementById('memberSearchInput');
  if (searchInput) searchInput.value = '';
  const searchAnswerCard = document.getElementById('memberSearchAnswerCard');
  if (searchAnswerCard) searchAnswerCard.style.display = 'none';

  // Load detailed profile from backend
  const profileContainer = document.getElementById('familyDetailPanel');
  if (!profileContainer) return;

  try {
    const res = await Api.familyTree.getProfile(personId);
    const data = res.data;

    renderMemberDetailPanel(data);
  } catch (err) {
    console.error('Failed to load profile for person:', personId, err);
  }
}

/**
 * Handle Patient Self selection
 */
function selectPatientSelf() {
  selectedMemberId = 0;
  document.querySelectorAll('.tree-node-card').forEach(el => el.classList.remove('selected'));
  const selfCard = document.getElementById('tree-node-0');
  if (selfCard) selfCard.classList.add('selected');
  drawConnectionLines();

  const profileContainer = document.getElementById('familyDetailPanel');
  if (!profileContainer) return;

  const patientName = treeData?.patient?.name || 'Eleanor Vance';
  const avatarUrl = treeData?.patient?.photo_url || 'assets/avatars/eleanor_vance.svg';

  profileContainer.innerHTML = `
    <div class="family-profile-header">
      <div class="family-profile-avatar-lg">
        <img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(patientName)}" onerror="this.onerror=null; this.src='assets/avatars/eleanor_vance.svg';">
      </div>
      <div class="family-profile-meta">
        <h2>${escapeHtml(patientName)}</h2>
        <span class="rel-badge">Patient (Primary Space)</span>
        <div style="font-size: 11px; color: var(--text-secondary);">Core Memory Anchor &bull; 42 Maplewood Ave</div>
      </div>
    </div>

    <div class="family-stats-grid">
      <div class="family-stat-item">
        <div class="family-stat-val">${treeData?.total_family_members || 0}</div>
        <div class="family-stat-lbl">Family</div>
      </div>
      <div class="family-stat-item">
        <div class="family-stat-val">${treeData?.relationships?.length || 0}</div>
        <div class="family-stat-lbl">Links</div>
      </div>
      <div class="family-stat-item">
        <div class="family-stat-val">5</div>
        <div class="family-stat-lbl">Generations</div>
      </div>
      <div class="family-stat-item">
        <div class="family-stat-val" style="color: #16A34A;">Active</div>
        <div class="family-stat-lbl">Status</div>
      </div>
    </div>

    <div style="padding: 12px; background: #F8FAFC; border: 1px solid var(--border-light); border-radius: 6px; font-size: 12px; color: var(--text-secondary); line-height: 1.5;">
      Click on any family member node in the tree (such as <strong>Sarah Jenkins</strong>, <strong>Leo Jenkins</strong>, or <strong>Oliver Vance</strong>) to view their verified memories, previous family visits, shared photographs, and scheduled meetings.
    </div>
  `;
}

/**
 * Render the complete profile overview and tabs in the side panel
 */
function renderMemberDetailPanel(data) {
  const profileContainer = document.getElementById('familyDetailPanel');
  if (!profileContainer) return;

  const p = data.person;
  const stats = data.stats;
  const avatarUrl = getMemberAvatarUrl(p);

  const avatarHtml = `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(p.name)}" onerror="this.onerror=null; this.src='assets/avatars/avatar_default.svg';">`;

  // Generation label
  const genLabels = {
    '-2': 'Grandparent',
    '-1': 'Parent / Aunt / Uncle',
    '0': 'Peer / Sibling / Spouse',
    '1': 'Child',
    '2': 'Grandchild'
  };
  const genText = genLabels[String(p.generation)] || `Generation ${p.generation}`;

  profileContainer.innerHTML = `
    <!-- Profile Header -->
    <div class="family-profile-header">
      <div class="family-profile-avatar-lg">
        ${avatarHtml}
      </div>
      <div class="family-profile-meta">
        <h2>${escapeHtml(p.name)}</h2>
        <span class="rel-badge">${escapeHtml(p.relationship)}</span>
        <div style="font-size: 11px; color: var(--text-muted); display: flex; align-items: center; gap: 6px;">
          <span>${genText}</span>
          ${p.birth_date ? `&bull; <span>Born ${escapeHtml(p.birth_date)}</span>` : ''}
        </div>
      </div>
    </div>

    <!-- Stats Summary Strip -->
    <div class="family-stats-grid">
      <div class="family-stat-item">
        <div class="family-stat-val">${stats.total}</div>
        <div class="family-stat-lbl">Memories</div>
      </div>
      <div class="family-stat-item">
        <div class="family-stat-val" style="color: #2563EB;">${stats.verified}</div>
        <div class="family-stat-lbl">Verified</div>
      </div>
      <div class="family-stat-item">
        <div class="family-stat-val">${stats.photos_count}</div>
        <div class="family-stat-lbl">Photos</div>
      </div>
      <div class="family-stat-item">
        <div class="family-stat-val">${data.meetings_count || 0}</div>
        <div class="family-stat-lbl">Meetings</div>
      </div>
    </div>

    <!-- Notes / Description -->
    ${p.description || p.notes ? `
      <div style="font-size: 11px; color: var(--text-secondary); background: #FAFAFA; border: 1px solid var(--border-light); border-radius: 4px; padding: 8px 10px; margin-bottom: 12px; line-height: 1.45;">
        ${escapeHtml(p.description || p.notes)}
      </div>
    ` : ''}

    <!-- Natural Language Memory Search Bar -->
    <div class="member-search-box">
      <div style="font-size: 11px; font-weight: 600; color: var(--text-primary); margin-bottom: 4px;">
        Ask about ${escapeHtml(p.name)}:
      </div>
      <form id="memberSearchForm" onsubmit="event.preventDefault(); submitSearchFromInput(${p.id});" class="member-search-input-wrap">
        <input type="text" id="memberSearchInput" class="member-search-input" placeholder="e.g. When did ${escapeHtml(p.name.split(' ')[0])} last visit?">
        <button type="submit" class="btn btn-secondary btn-sm" style="padding: 6px 10px;">Search</button>
      </form>

      <!-- Pre-set Search Chips -->
      <div class="member-search-chips">
        <button type="button" class="member-chip" onclick="quickSearchMember(${p.id}, 'When did ${escapeHtml(p.name)} last visit?')">Last visit</button>
        <button type="button" class="member-chip" onclick="quickSearchMember(${p.id}, 'Show me photographs with ${escapeHtml(p.name)}')">Photographs</button>
        <button type="button" class="member-chip" onclick="quickSearchMember(${p.id}, 'What did we do during our last meeting?')">Shared activities</button>
        <button type="button" class="member-chip" onclick="quickSearchMember(${p.id}, 'Show all birthday celebrations')">Celebrations</button>
      </div>
    </div>

    <!-- AI Grounded Answer Card (Rendered dynamically on search) -->
    <div id="memberSearchAnswerCard" class="member-ai-answer-card" style="display: none;">
      <div class="member-ai-answer-header">
        <span>Grounded Memory Retrieval</span>
        <button type="button" class="btn-text" onclick="closeSearchAnswer()" style="font-size: 14px; color: var(--text-muted);">&times;</button>
      </div>
      <div id="memberSearchAnswerText" style="line-height: 1.5; color: var(--text-primary); margin-bottom: 6px;"></div>
      <div id="memberSearchPhotoWrap"></div>
      <div id="memberSearchEvidenceWrap" style="font-size: 10px; color: var(--text-muted); border-top: 1px solid #E2E8F0; padding-top: 4px; margin-top: 6px;"></div>
    </div>

    <!-- Interactive Section Tabs -->
    <div class="family-tabs">
      <button type="button" class="family-tab-btn ${currentTab === 'memories' ? 'active' : ''}" onclick="switchDetailTab('memories', ${p.id})">Memories (${stats.total})</button>
      <button type="button" class="family-tab-btn ${currentTab === 'meetings' ? 'active' : ''}" onclick="switchDetailTab('meetings', ${p.id})">Meetings (${data.meetings_count || 0})</button>
      <button type="button" class="family-tab-btn ${currentTab === 'photos' ? 'active' : ''}" onclick="switchDetailTab('photos', ${p.id})">Photos (${stats.photos_count})</button>
      <button type="button" class="family-tab-btn ${currentTab === 'events' ? 'active' : ''}" onclick="switchDetailTab('events', ${p.id})">Events (${stats.events_count})</button>
      <button type="button" class="family-tab-btn ${currentTab === 'connections' ? 'active' : ''}" onclick="switchDetailTab('connections', ${p.id})">Family Links</button>
    </div>

    <!-- Tab Content Pane -->
    <div id="familyTabContent">
      <div style="text-align: center; padding: 20px; font-size: 11px; color: var(--text-muted);">Loading memories...</div>
    </div>

    <!-- Caregiver Actions (if caregiver) -->
    <div style="margin-top: 14px; border-top: 1px solid var(--border-light); padding-top: 10px; display: flex; justify-content: space-between; align-items: center;">
      <button class="btn btn-secondary btn-sm" onclick="openAddMeetingModal(${p.id})" style="font-size: 11px;">
        + Schedule Visit
      </button>
      <button class="btn btn-outline btn-sm" onclick="openAddMemoryModal(${p.id}, '${escapeHtml(p.name).replace(/'/g, "\\'")}')" style="font-size: 11px;">
        + Add Memory
      </button>
    </div>
  `;

  // Render initial tab content
  loadTabContent(currentTab, p.id, p);
}

function switchDetailTab(tabName, personId) {
  currentTab = tabName;
  document.querySelectorAll('.family-tab-btn').forEach(btn => btn.classList.remove('active'));
  if (event && event.target) {
    event.target.classList.add('active');
  }
  loadTabContent(tabName, personId);
}

async function loadTabContent(tabName, personId, personObj = null) {
  const container = document.getElementById('familyTabContent');
  if (!container) return;

  if (tabName === 'memories') {
    try {
      const res = await Api.familyTree.getMemories(personId);
      renderMemoriesTab(container, res.data);
    } catch (e) {
      container.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); padding: 12px;">Failed to load memories.</div>';
    }
  } else if (tabName === 'meetings') {
    try {
      const res = await Api.familyMeetings.getMeetings({ personId });
      const meetings = res.data?.all || res.data?.meetings || [];
      const pName = personObj ? personObj.name : 'Family Member';
      renderMeetingsTab(container, meetings, pName, personId);
    } catch (e) {
      container.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); padding: 12px;">Failed to load meetings.</div>';
    }
  } else if (tabName === 'photos') {
    try {
      const res = await Api.familyTree.getPhotos(personId);
      renderPhotosTab(container, res.data);
    } catch (e) {
      container.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); padding: 12px;">Failed to load photos.</div>';
    }
  } else if (tabName === 'events') {
    try {
      const res = await Api.familyTree.getEvents(personId);
      renderEventsTab(container, res.data);
    } catch (e) {
      container.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); padding: 12px;">Failed to load events.</div>';
    }
  } else if (tabName === 'connections') {
    try {
      const res = await Api.familyTree.getConnections(personId);
      renderConnectionsTab(container, res.data);
    } catch (e) {
      container.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); padding: 12px;">Failed to load connections.</div>';
    }
  }
}

/**
 * Render Chronological Memories Tab
 */
function renderMemoriesTab(container, memories) {
  if (!memories || memories.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 11px;">
        No memories have been recorded for this family member yet.
      </div>
    `;
    return;
  }

  const itemsHtml = memories.map(m => {
    const isVerified = m.verification_status === 'caregiver_verified' || m.verification_status === 'evidence_supported';
    const badgeClass = isVerified ? 'badge-verified' : (m.verification_status === 'needs_review' ? 'badge-pending' : 'badge-neutral');
    const badgeLabel = isVerified ? 'Verified' : (m.verification_status === 'needs_review' ? 'Needs Review' : 'Unverified');

    return `
      <div class="member-memory-card">
        <div class="member-memory-card-header">
          <span class="member-memory-card-title">${escapeHtml(m.title)}</span>
          <span class="badge ${badgeClass}" style="font-size: 9px;"><span class="badge-dot"></span> ${badgeLabel}</span>
        </div>
        <div class="member-memory-card-date">${escapeHtml(m.event_date || 'Date unrecorded')} &bull; <span style="color: var(--accent-blue);">${escapeHtml(m.category)}</span></div>
        <div class="member-memory-card-desc">${escapeHtml(m.description)}</div>
        ${m.media_url ? `
          <div style="margin: 6px 0;">
            <img src="${escapeHtml(m.media_url)}" alt="Memory photograph" style="max-width: 100%; max-height: 120px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-light);" onerror="this.style.display='none'">
          </div>
        ` : ''}
        <div class="member-memory-card-footer">
          <span>Source: ${escapeHtml(m.source_reference || m.source_type || 'Family Record')}</span>
          <a href="timeline.html" style="color: var(--accent-blue); text-decoration: none;">View in Timeline &rarr;</a>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `<div class="member-timeline-list">${itemsHtml}</div>`;
}

/**
 * Render Photograph Gallery Tab
 */
function renderPhotosTab(container, photos) {
  if (!photos || photos.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 11px;">
        No photographs are currently associated with this person.
      </div>
    `;
    return;
  }

  const itemsHtml = photos.map(p => `
    <div class="member-photo-thumb" onclick="openPhotoModal('${escapeHtml(p.media_url)}', '${escapeHtml(p.title).replace(/'/g, "\\'")}', '${escapeHtml(p.description || '').replace(/'/g, "\\'")}', '${escapeHtml(p.event_date || '')}')">
      <img src="${escapeHtml(p.media_url)}" alt="${escapeHtml(p.title)}" onerror="this.onerror=null; this.src='assets/favicon.svg';">
      <div class="member-photo-caption">${escapeHtml(p.title)}</div>
    </div>
  `).join('');

  container.innerHTML = `<div class="member-photos-grid">${itemsHtml}</div>`;
}

/**
 * Render Events Tab
 */
function renderEventsTab(container, events) {
  if (!events || events.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 11px;">
        No shared events recorded yet.
      </div>
    `;
    return;
  }

  const itemsHtml = events.map(ev => `
    <div class="member-memory-card">
      <div class="member-memory-card-header">
        <span class="member-memory-card-title">${escapeHtml(ev.title)}</span>
        <span class="badge badge-neutral" style="font-size: 9px;">${escapeHtml(ev.category)}</span>
      </div>
      <div class="member-memory-card-date">${escapeHtml(ev.event_date || 'Date unrecorded')}</div>
      <div class="member-memory-card-desc">${escapeHtml(ev.description)}</div>
    </div>
  `).join('');

  container.innerHTML = `<div class="member-timeline-list">${itemsHtml}</div>`;
}

/**
 * Render Connections Tab
 */
function renderConnectionsTab(container, data) {
  const familyLinks = data.family_links || [];
  const kgLinks = data.knowledge_graph_connections || [];

  if (familyLinks.length === 0 && kgLinks.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 11px;">
        No connected family links recorded. Ask your caregiver to connect family members.
      </div>
    `;
    return;
  }

  const linksHtml = familyLinks.map(rel => {
    const isPersonA = rel.person_id_a === data.person_id;
    const connectedPersonId = isPersonA ? rel.person_id_b : rel.person_id_a;
    const connectedName = isPersonA ? rel.person_b_name : rel.person_a_name;
    const connectedRel = isPersonA ? rel.person_b_rel : rel.person_a_rel;

    return `
      <div class="connected-relative-item" onclick="selectFamilyMember(${connectedPersonId})">
        <div>
          <div style="font-size: 12px; font-weight: 600; color: var(--text-primary);">${escapeHtml(connectedName)}</div>
          <div style="font-size: 10px; color: var(--text-muted);">${escapeHtml(rel.relation_label || rel.relationship_type)} &bull; ${escapeHtml(connectedRel || '')}</div>
        </div>
        <span style="font-size: 12px; color: #2563EB;">View &rarr;</span>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">Family Relationships:</div>
    <div class="connected-relatives-list">${linksHtml}</div>
  `;
}

/**
 * Natural Language Query Execution
 */
function submitSearchFromInput(personId) {
  const input = document.getElementById('memberSearchInput');
  if (input && input.value.trim()) {
    performMemberSearch(personId, input.value.trim());
  }
}

function quickSearchMember(personId, queryText) {
  const input = document.getElementById('memberSearchInput');
  if (input) input.value = queryText;
  performMemberSearch(personId, queryText);
}

async function performMemberSearch(personId, queryText) {
  const card = document.getElementById('memberSearchAnswerCard');
  const answerText = document.getElementById('memberSearchAnswerText');
  const photoWrap = document.getElementById('memberSearchPhotoWrap');
  const evidenceWrap = document.getElementById('memberSearchEvidenceWrap');

  if (!card || !answerText) return;

  card.style.display = 'block';
  answerText.innerHTML = '<span style="color: var(--text-muted); font-size: 11px;">Searching verified records...</span>';
  if (photoWrap) photoWrap.innerHTML = '';
  if (evidenceWrap) evidenceWrap.innerHTML = '';

  try {
    const res = await Api.familyTree.searchMemories(personId, queryText);
    const result = res.data;

    answerText.textContent = result.response;

    if (result.has_photograph && result.photograph_url && photoWrap) {
      photoWrap.innerHTML = `
        <div style="margin: 6px 0;">
          <img src="${escapeHtml(result.photograph_url)}" alt="Memory photograph" style="max-width: 100%; max-height: 140px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-color);" onerror="this.style.display='none'">
        </div>
      `;
    }

    if (result.evidence && result.evidence.length > 0 && evidenceWrap) {
      evidenceWrap.innerHTML = `
        <strong>Verified Supporting Evidence:</strong> ${escapeHtml(result.evidence[0].title)} (${escapeHtml(result.evidence[0].event_date || 'Date verified')})
      `;
    }
  } catch (err) {
    answerText.textContent = 'I could not find enough verified memories about this event.';
  }
}

function closeSearchAnswer() {
  const card = document.getElementById('memberSearchAnswerCard');
  if (card) card.style.display = 'none';
}

/**
 * Photo Preview Modal
 */
function openPhotoModal(imgUrl, title, desc, date) {
  const modal = document.getElementById('photoPreviewModal');
  const imgEl = document.getElementById('previewModalImage');
  const titleEl = document.getElementById('previewModalTitle');
  const descEl = document.getElementById('previewModalDesc');
  const dateEl = document.getElementById('previewModalDate');

  if (!modal || !imgEl) return;

  imgEl.src = imgUrl;
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;
  if (dateEl) dateEl.textContent = date ? `Recorded: ${date}` : '';

  modal.style.display = 'flex';
}

function closePhotoModal() {
  const modal = document.getElementById('photoPreviewModal');
  if (modal) modal.style.display = 'none';
}

/**
 * Caregiver Management: Add Family Member Modal
 */
function openAddMemberModal() {
  const modal = document.getElementById('addMemberModal');
  if (modal) modal.style.display = 'flex';
}

function closeAddMemberModal() {
  const modal = document.getElementById('addMemberModal');
  if (modal) modal.style.display = 'none';
}

async function submitAddMember(event) {
  event.preventDefault();
  const name = document.getElementById('newMemberName').value.trim();
  const relationship = document.getElementById('newMemberRel').value.trim();
  const generation = parseInt(document.getElementById('newMemberGen').value, 10);
  const birthDate = document.getElementById('newMemberBirth').value || null;
  const notes = document.getElementById('newMemberNotes').value.trim() || '';

  if (!name || !relationship) {
    alert('Please enter both name and relationship.');
    return;
  }

  try {
    await Api.familyTree.addMember({
      name,
      relationship,
      generation,
      birth_date: birthDate,
      notes
    });

    closeAddMemberModal();
    loadFamilyTree();
  } catch (err) {
    alert(err.message || 'Failed to add family member.');
  }
}

/**
 * Caregiver Management: Add Memory for Member
 */
function openAddMemoryModal(personId, personName) {
  const modal = document.getElementById('addMemoryModal');
  const targetNameEl = document.getElementById('addMemoryPersonName');
  const personIdInput = document.getElementById('addMemoryPersonId');

  if (!modal) return;

  if (targetNameEl) targetNameEl.textContent = personName;
  if (personIdInput) personIdInput.value = personId;

  modal.style.display = 'flex';
}

function closeAddMemoryModal() {
  const modal = document.getElementById('addMemoryModal');
  if (modal) modal.style.display = 'none';
}

async function submitAddMemory(event) {
  event.preventDefault();
  const personId = document.getElementById('addMemoryPersonId').value;
  const title = document.getElementById('newMemoryTitle').value.trim();
  const description = document.getElementById('newMemoryDesc').value.trim();
  const category = document.getElementById('newMemoryCategory').value;
  const eventDate = document.getElementById('newMemoryDate').value || null;

  if (!title || !description) {
    alert('Please enter title and description.');
    return;
  }

  try {
    await Api.familyTree.addPersonMemory(personId, {
      title,
      description,
      category,
      event_date: eventDate,
      verification_status: 'caregiver_verified'
    });

    closeAddMemoryModal();
    selectFamilyMember(personId);
  } catch (err) {
    alert(err.message || 'Failed to record memory.');
  }
}

// Helpers
function getInitials(name) {
  if (!name) return 'FM';
  return name.split(' ')
    .filter(Boolean)
    .map(p => p[0].toUpperCase())
    .slice(0, 2)
    .join('');
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function debounce(fn, wait) {
  let timer;
  return function(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

/* ==========================================================================
   FAMILY MEETINGS MANAGEMENT CLIENT LOGIC
   ========================================================================== */

let cachedMeetings = {
  all: [],
  upcoming: [],
  past: []
};

/**
 * Render Meetings Tab in Member Profile Side Panel
 */
function renderMeetingsTab(container, meetings, personName, personId) {
  const safeName = escapeHtml(personName);

  if (!meetings || meetings.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px 12px; color: var(--text-muted); font-size: 11px;">
        <div style="margin-bottom: 8px; color: var(--text-primary); font-weight: 600;">No scheduled meetings with ${safeName}</div>
        <div style="margin-bottom: 14px;">Plan a family visit, memory consolidation session, or routine call.</div>
        <button class="btn btn-primary btn-sm" onclick="openAddMeetingModal(${personId})" style="font-size: 11px;">
          + Schedule Visit with ${safeName}
        </button>
      </div>
    `;
    return;
  }

  const itemsHtml = meetings.map(m => {
    const isPast = !m.is_upcoming || m.status === 'completed';
    const statusClass = m.status === 'scheduled' ? 'scheduled' : (m.status === 'completed' ? 'completed' : (m.status === 'rescheduled' ? 'rescheduled' : 'cancelled'));

    return `
      <div class="member-meeting-item">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
          <span class="member-meeting-title">${escapeHtml(m.title)}</span>
          <span class="meeting-status-badge ${statusClass}" style="font-size: 9px; padding: 1px 5px;">${escapeHtml(m.status)}</span>
        </div>
        <div class="member-meeting-date">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display: inline-block; vertical-align: middle; margin-right: 3px;"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
          ${formatDisplayDate(m.meeting_date)} &bull; ${formatTime(m.meeting_time)} (${m.duration_minutes || 60}m)
        </div>
        <div class="member-meeting-loc">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display: inline-block; vertical-align: middle; margin-right: 3px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          ${escapeHtml(m.location)}
        </div>
        ${m.notes ? `
          <div style="font-size: 10px; color: var(--text-muted); background: #FAFAFA; border: 1px solid var(--border-light); border-radius: 4px; padding: 4px 6px; margin-top: 2px;">
            ${escapeHtml(m.notes)}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div style="margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;">
      <span style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted);">
        All Visits &amp; Meetings (${meetings.length})
      </span>
      <button class="btn btn-secondary btn-sm" onclick="openAddMeetingModal(${personId})" style="padding: 2px 7px; font-size: 10px;">
        + Schedule Visit
      </button>
    </div>
    <div class="member-timeline-list">${itemsHtml}</div>
  `;
}

/**
 * Fetch and load all family meetings from backend API
 */
async function loadFamilyMeetings() {
  try {
    const res = await Api.familyMeetings.getMeetings();
    const data = res.data || {};

    cachedMeetings.all = data.all || [];
    cachedMeetings.upcoming = data.upcoming || [];
    cachedMeetings.past = data.past || [];

    // Update count badges
    const upBadge = document.getElementById('upcomingMeetingsCountBadge');
    if (upBadge) upBadge.textContent = cachedMeetings.upcoming.length;

    const pastBadge = document.getElementById('pastMeetingsCountBadge');
    if (pastBadge) pastBadge.textContent = cachedMeetings.past.length;

    const toggleBtn = document.getElementById('pastMeetingsToggleBtn');
    if (toggleBtn) {
      const isVisible = document.getElementById('pastMeetingsGrid')?.style.display !== 'none';
      toggleBtn.innerHTML = `<span>${isVisible ? 'Hide Past Meetings' : 'Show Past Meetings'} (${cachedMeetings.past.length})</span> <span id="pastToggleArrow">${isVisible ? '&uarr;' : '&darr;'}</span>`;
    }

    renderUpcomingMeetings(cachedMeetings.upcoming);
    renderPastMeetings(cachedMeetings.past);
  } catch (err) {
    console.error('Failed to load family meetings:', err);
  }
}

/**
 * Render Upcoming Meetings Cards Grid
 */
function renderUpcomingMeetings(upcoming) {
  const grid = document.getElementById('upcomingMeetingsGrid');
  const emptyEl = document.getElementById('upcomingMeetingsEmpty');
  if (!grid) return;

  if (!upcoming || upcoming.length === 0) {
    grid.style.display = 'none';
    if (emptyEl) emptyEl.style.display = 'block';
    return;
  }

  if (emptyEl) emptyEl.style.display = 'none';
  grid.style.display = 'grid';

  grid.innerHTML = upcoming.map(m => renderMeetingCardHtml(m, false)).join('');
}

/**
 * Render Past Meetings Cards Grid
 */
function renderPastMeetings(past) {
  const grid = document.getElementById('pastMeetingsGrid');
  const emptyEl = document.getElementById('pastMeetingsEmpty');
  if (!grid) return;

  if (!past || past.length === 0) {
    if (emptyEl) emptyEl.style.display = 'block';
    grid.innerHTML = '';
    return;
  }

  if (emptyEl) emptyEl.style.display = 'none';
  grid.innerHTML = past.map(m => renderMeetingCardHtml(m, true)).join('');
}

/**
 * Generate HTML string for an individual meeting card
 */
function renderMeetingCardHtml(m, isPast) {
  const { month, day } = parseDateParts(m.meeting_date);
  const formattedDate = formatDisplayDate(m.meeting_date);
  const formattedTime = formatTime(m.meeting_time);
  const statusClass = m.status === 'scheduled' ? 'scheduled' : (m.status === 'completed' ? 'completed' : (m.status === 'rescheduled' ? 'rescheduled' : 'cancelled'));

  // Participants pill tags with circular mini avatars
  const participantsHtml = (m.participants || []).map(p => {
    const avatarUrl = p.photo_url || getMemberAvatarUrl(p);
    return `
      <span class="meeting-participant-pill" onclick="selectMemberAndScroll(${p.person_id})" title="Click to view ${escapeHtml(p.name)}'s memories">
        <span class="participant-pill-avatar">
          <img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(p.name)}" onerror="this.onerror=null; this.src='assets/avatars/avatar_default.svg';">
        </span>
        <span>${escapeHtml(p.name)}</span>
      </span>
    `;
  }).join('');

  return `
    <div class="meeting-card ${selectedMemberId && (m.participants || []).some(p => p.person_id === selectedMemberId) ? 'highlighted' : ''}" id="meeting-card-${m.id}">
      <div class="meeting-card-top">
        <div class="meeting-date-box">
          <span class="month">${month}</span>
          <span class="day">${day}</span>
        </div>
        <div class="meeting-main-info">
          <h3 class="meeting-title">${escapeHtml(m.title)}</h3>
          <span class="meeting-purpose-tag">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
            ${escapeHtml(m.purpose || 'Family Visit')}
          </span>
        </div>
      </div>

      <div class="meeting-meta-list">
        <div class="meeting-meta-item">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
          <span>${formattedDate} &bull; ${formattedTime} (${m.duration_minutes || 60} mins)</span>
        </div>
        <div class="meeting-meta-item">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(m.location)}</span>
        </div>
      </div>

      ${(m.participants && m.participants.length > 0) ? `
        <div class="meeting-participants-section">
          <div class="meeting-participants-label">Participating Family Members (${m.participants.length})</div>
          <div class="meeting-participants-wrap">
            ${participantsHtml}
          </div>
        </div>
      ` : ''}

      ${m.notes ? `
        <div class="meeting-notes-box">
          <strong>Agenda / Notes:</strong> ${escapeHtml(m.notes)}
        </div>
      ` : ''}

      <div class="meeting-footer-bar">
        <span class="meeting-status-badge ${statusClass}">
          <span class="badge-dot"></span> ${escapeHtml(m.status)}
        </span>

        <div class="meeting-actions-group">
          ${!isPast && m.status !== 'cancelled' ? `
            <button type="button" class="meeting-action-btn" onclick="rescheduleMeeting(${m.id})" title="Reschedule this meeting">
              Reschedule
            </button>
            <button type="button" class="meeting-action-btn" onclick="cancelMeeting(${m.id})" title="Cancel this meeting">
              Cancel
            </button>
          ` : ''}
          <button type="button" class="meeting-action-btn" onclick="openEditMeetingModal(${m.id})" title="Edit meeting details">
            Edit
          </button>
          <button type="button" class="meeting-action-btn delete" onclick="deleteMeeting(${m.id})" title="Delete meeting record">
            Delete
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Toggle visibility of Past Meetings section
 */
function togglePastMeetings() {
  const grid = document.getElementById('pastMeetingsGrid');
  const toggleBtn = document.getElementById('pastMeetingsToggleBtn');
  if (!grid) return;

  const isHidden = grid.style.display === 'none' || grid.style.display === '';
  grid.style.display = isHidden ? 'grid' : 'none';

  if (toggleBtn) {
    toggleBtn.innerHTML = `<span>${isHidden ? 'Hide Past Meetings' : 'Show Past Meetings'} (${cachedMeetings.past.length})</span> <span id="pastToggleArrow">${isHidden ? '&uarr;' : '&darr;'}</span>`;
  }
}

/**
 * Populate Participating Family Members Checkbox List in Modal
 */
function populateParticipantsChecklist(selectedIds = []) {
  const container = document.getElementById('meetingParticipantsChecklist');
  if (!container) return;

  const members = treeData?.members || [];
  if (members.length === 0) {
    container.innerHTML = '<div style="font-size: 11px; color: var(--text-muted); padding: 8px;">No family members registered yet.</div>';
    return;
  }

  container.innerHTML = members.map(m => {
    const isChecked = selectedIds.includes(m.id) || selectedIds.includes(String(m.id));
    const avatarUrl = getMemberAvatarUrl(m);

    return `
      <label class="participant-check-label">
        <input type="checkbox" name="meetingParticipant" value="${m.id}" ${isChecked ? 'checked' : ''}>
        <span class="participant-check-avatar">
          <img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(m.name)}" onerror="this.onerror=null; this.src='assets/avatars/avatar_default.svg';">
        </span>
        <span style="font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(m.name)}</span>
        <span style="color: var(--text-muted); font-size: 10px;">(${escapeHtml(m.relationship)})</span>
      </label>
    `;
  }).join('');
}

/**
 * Open Modal to Add a New Family Meeting
 */
function openAddMeetingModal(preselectedPersonId = null) {
  const modal = document.getElementById('meetingModal');
  const titleEl = document.getElementById('meetingModalTitle');
  const idInput = document.getElementById('meetingId');
  const titleInput = document.getElementById('meetingTitle');
  const dateInput = document.getElementById('meetingDate');
  const timeInput = document.getElementById('meetingTime');
  const locInput = document.getElementById('meetingLocation');
  const purposeInput = document.getElementById('meetingPurpose');
  const durInput = document.getElementById('meetingDuration');
  const statusInput = document.getElementById('meetingStatus');
  const notesInput = document.getElementById('meetingNotes');

  if (!modal) return;

  if (titleEl) titleEl.textContent = 'Schedule Family Meeting';
  if (idInput) idInput.value = '';
  if (titleInput) titleInput.value = '';

  // Default date: Next Saturday or 3 days from today
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 3);
  const yyyy = targetDate.getFullYear();
  const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
  const dd = String(targetDate.getDate()).padStart(2, '0');

  if (dateInput) dateInput.value = `${yyyy}-${mm}-${dd}`;
  if (timeInput) timeInput.value = '15:00';
  if (locInput) locInput.value = 'Living Room & Sunroom, 42 Maplewood Ave';
  if (purposeInput) purposeInput.value = 'Family Visit & Memory Review';
  if (durInput) durInput.value = '60';
  if (statusInput) statusInput.value = 'scheduled';
  if (notesInput) notesInput.value = '';

  const preselected = preselectedPersonId ? [Number(preselectedPersonId)] : [];
  populateParticipantsChecklist(preselected);

  modal.style.display = 'flex';
}

/**
 * Open Modal to Edit an Existing Family Meeting
 */
async function openEditMeetingModal(meetingId) {
  const modal = document.getElementById('meetingModal');
  const titleEl = document.getElementById('meetingModalTitle');
  const idInput = document.getElementById('meetingId');
  const titleInput = document.getElementById('meetingTitle');
  const dateInput = document.getElementById('meetingDate');
  const timeInput = document.getElementById('meetingTime');
  const locInput = document.getElementById('meetingLocation');
  const purposeInput = document.getElementById('meetingPurpose');
  const durInput = document.getElementById('meetingDuration');
  const statusInput = document.getElementById('meetingStatus');
  const notesInput = document.getElementById('meetingNotes');

  if (!modal) return;

  try {
    const res = await Api.familyMeetings.getMeeting(meetingId);
    const m = res.data;
    if (!m) return;

    if (titleEl) titleEl.textContent = 'Edit Family Meeting';
    if (idInput) idInput.value = m.id;
    if (titleInput) titleInput.value = m.title || '';
    if (dateInput) dateInput.value = m.meeting_date || '';
    if (timeInput) timeInput.value = m.meeting_time || '';
    if (locInput) locInput.value = m.location || '';
    if (purposeInput) purposeInput.value = m.purpose || 'Family Visit & Memory Review';
    if (durInput) durInput.value = String(m.duration_minutes || 60);
    if (statusInput) statusInput.value = m.status || 'scheduled';
    if (notesInput) notesInput.value = m.notes || '';

    const selectedIds = (m.participants || []).map(p => p.person_id);
    populateParticipantsChecklist(selectedIds);

    modal.style.display = 'flex';
  } catch (err) {
    alert('Failed to load meeting details: ' + (err.message || 'Server error'));
  }
}

/**
 * Close Meeting Modal
 */
function closeMeetingModal() {
  const modal = document.getElementById('meetingModal');
  if (modal) modal.style.display = 'none';
}

/**
 * Handle Add/Edit Meeting Form Submission
 */
async function submitMeetingForm(event) {
  event.preventDefault();

  const id = document.getElementById('meetingId').value;
  const title = document.getElementById('meetingTitle').value.trim();
  const meetingDate = document.getElementById('meetingDate').value;
  const meetingTime = document.getElementById('meetingTime').value;
  const purpose = document.getElementById('meetingPurpose').value;
  const duration = parseInt(document.getElementById('meetingDuration').value, 10) || 60;
  const location = document.getElementById('meetingLocation').value.trim();
  const status = document.getElementById('meetingStatus').value;
  const notes = document.getElementById('meetingNotes').value.trim();

  // Collect checked participant checkboxes
  const checkboxes = document.querySelectorAll('input[name="meetingParticipant"]:checked');
  const participantIds = Array.from(checkboxes).map(cb => parseInt(cb.value, 10));

  if (!title || !meetingDate || !meetingTime || !location) {
    alert('Please fill in Title, Date, Time, and Location.');
    return;
  }

  const payload = {
    title,
    meeting_date: meetingDate,
    meeting_time: meetingTime,
    purpose,
    duration_minutes: duration,
    location,
    status,
    notes,
    participant_ids: participantIds
  };

  try {
    if (id) {
      await Api.familyMeetings.updateMeeting(id, payload);
    } else {
      await Api.familyMeetings.createMeeting(payload);
    }

    closeMeetingModal();
    await loadFamilyMeetings();

    // If currently inspecting a family member, refresh their profile panel
    if (selectedMemberId && selectedMemberId !== 0) {
      selectFamilyMember(selectedMemberId);
    }
  } catch (err) {
    alert(err.message || 'Failed to save family meeting.');
  }
}

/**
 * Mark a meeting as rescheduled and open edit modal
 */
function rescheduleMeeting(meetingId) {
  openEditMeetingModal(meetingId);
  setTimeout(() => {
    const statusSelect = document.getElementById('meetingStatus');
    if (statusSelect) statusSelect.value = 'rescheduled';
    const dateInput = document.getElementById('meetingDate');
    if (dateInput) dateInput.focus();
  }, 100);
}

/**
 * Cancel a meeting with confirmation
 */
async function cancelMeeting(meetingId) {
  if (!confirm('Are you sure you want to cancel this family meeting?')) return;

  try {
    await Api.familyMeetings.updateMeeting(meetingId, { status: 'cancelled' });
    await loadFamilyMeetings();

    if (selectedMemberId && selectedMemberId !== 0) {
      selectFamilyMember(selectedMemberId);
    }
  } catch (err) {
    alert(err.message || 'Failed to cancel meeting.');
  }
}

/**
 * Delete a meeting record with confirmation
 */
async function deleteMeeting(meetingId) {
  if (!confirm('Are you sure you want to permanently delete this meeting record?')) return;

  try {
    await Api.familyMeetings.deleteMeeting(meetingId);
    await loadFamilyMeetings();

    if (selectedMemberId && selectedMemberId !== 0) {
      selectFamilyMember(selectedMemberId);
    }
  } catch (err) {
    alert(err.message || 'Failed to delete meeting.');
  }
}

/**
 * Select a family member and smoothly scroll page to center graph and detail panel
 */
function selectMemberAndScroll(personId) {
  if (!personId) return;

  selectFamilyMember(personId);

  // Smoothly scroll window to family tree viewport
  const viewport = document.getElementById('treeViewport');
  if (viewport) {
    viewport.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Highlight corresponding card
  const nodeEl = document.getElementById(`tree-node-${personId}`);
  if (nodeEl) {
    nodeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
}

// Date & Time Formatting Helpers
function parseDateParts(dateStr) {
  if (!dateStr) return { month: 'NOV', day: '18' };
  const parts = dateStr.split('-');
  if (parts.length < 3) return { month: 'NOV', day: dateStr };

  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const month = months[monthIdx] || 'NOV';
  const day = parts[2];

  return { month, day };
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return 'Date unrecorded';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

function formatTime(timeStr) {
  if (!timeStr) return '03:00 PM';
  if (timeStr.includes('AM') || timeStr.includes('PM')) return timeStr;

  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;

  let hour = parseInt(parts[0], 10);
  const minute = parts[1];
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;

  return `${String(hour).padStart(2, '0')}:${minute} ${ampm}`;
}
