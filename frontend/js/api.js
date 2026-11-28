/**
 * MASTHISHQ — FRONTEND API CLIENT (PHASE 2)
 * Connects vanilla JS frontend to Node.js/Express/SQLite backend.
 */

const API_CONFIG = {
  // Dynamically determines backend API URL across local evaluation and production hosting
  baseUrl: (() => {
    if (window.API_BASE_URL) return window.API_BASE_URL;
    if (window.location.protocol === 'file:') return 'http://localhost:5000/api';
    // If running on backend server directly (port 5000) or deployed together on production domain
    if (window.location.port === '5000' || window.location.port === '5001' || (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')) {
      return '/api';
    }
    // Separate local static server (e.g. port 8000/3000)
    return 'http://localhost:5000/api';
  })()
};

const Api = {
  getToken() {
    return localStorage.getItem('masthishq_jwt_token') || null;
  },

  setToken(token) {
    if (token) {
      localStorage.setItem('masthishq_jwt_token', token);
    } else {
      localStorage.removeItem('masthishq_jwt_token');
    }
  },

  getUser() {
    try {
      const u = localStorage.getItem('masthishq_current_user');
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  },

  setUser(user) {
    if (user) {
      localStorage.setItem('masthishq_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('masthishq_current_user');
    }
  },

  logout() {
    this.setToken(null);
    this.setUser(null);
    window.location.href = 'login.html';
  },

  async request(endpoint, options = {}) {
    const url = `${API_CONFIG.baseUrl}${endpoint}`;
    const token = this.getToken();

    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };

    const config = {
      method: options.method || 'GET',
      headers,
      ...(options.body ? { body: JSON.stringify(options.body) } : {})
    };

    try {
      const response = await fetch(url, config);

      if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/register')) {
        console.warn('Session expired or unauthorized. Redirecting to login.');
        this.setToken(null);
        window.location.href = 'login.html';
        return null;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || `Request failed with status ${response.status}`);
      }

      return data;
    } catch (err) {
      console.error(`API request error on ${endpoint}:`, err.message);
      if ((typeof navigator !== 'undefined' && !navigator.onLine) || err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
        const offlineBanner = document.getElementById("offlineStatusBanner");
        if (offlineBanner) offlineBanner.style.display = "flex";
        throw new Error('Network connection unavailable. Please check your internet connection or verify the Masthishq backend server is running.');
      }
      throw err;
    }
  },

  // Auth Endpoints
  auth: {
    login: (email, password) => Api.request('/auth/login', { method: 'POST', body: { email, password } }),
    register: (userData) => Api.request('/auth/register', { method: 'POST', body: userData }),
    me: () => Api.request('/auth/me')
  },

  // People Endpoints
  people: {
    getAll: (search) => Api.request(`/people${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    getById: (id) => Api.request(`/people/${id}`),
    create: (data) => Api.request('/people', { method: 'POST', body: data }),
    update: (id, data) => Api.request(`/people/${id}`, { method: 'PUT', body: data }),
    delete: (id) => Api.request(`/people/${id}`, { method: 'DELETE' })
  },

  // Memories Endpoints
  memories: {
    getAll: (params = {}) => {
      const q = new URLSearchParams();
      if (params.category && params.category !== 'all') q.set('category', params.category);
      if (params.verification_status && params.verification_status !== 'all') q.set('verification_status', params.verification_status);
      if (params.search) q.set('search', params.search);
      const queryStr = q.toString() ? `?${q.toString()}` : '';
      return Api.request(`/memories${queryStr}`);
    },
    getById: (id) => Api.request(`/memories/${id}`),
    create: (data) => Api.request('/memories', { method: 'POST', body: data }),
    update: (id, data) => Api.request(`/memories/${id}`, { method: 'PUT', body: data }),
    delete: (id) => Api.request(`/memories/${id}`, { method: 'DELETE' }),
    upload: (data) => Api.request('/memories/upload', { method: 'POST', body: data }),
    search: (keyword) => Api.request(`/memories/search?q=${encodeURIComponent(keyword)}`),
    getDiscovery: () => Api.request('/memories/discovery'),
    getConflicts: () => Api.request('/memories/conflicts'),
    getDuplicates: () => Api.request('/memories/duplicates'),
    getAuditHistory: (id) => Api.request(`/memories/${id}/audit-history`),
    resolveConflict: (id, data) => Api.request(`/memories/conflicts/${id}/resolve`, { method: 'POST', body: data })
  },

  // Objects Endpoints
  objects: {
    getAll: () => Api.request('/objects'),
    getById: (id) => Api.request(`/objects/${id}`),
    create: (data) => Api.request('/objects', { method: 'POST', body: data }),
    update: (id, data) => Api.request(`/objects/${id}`, { method: 'PUT', body: data }),
    delete: (id) => Api.request(`/objects/${id}`, { method: 'DELETE' }),
    getHistory: (id) => Api.request(`/objects/${id}/history`),
    addHistory: (id, data) => Api.request(`/objects/${id}/history`, { method: 'POST', body: data })
  },

  // Reminders Endpoints
  reminders: {
    getAll: () => Api.request('/reminders'),
    create: (data) => Api.request('/reminders', { method: 'POST', body: data }),
    update: (id, data) => Api.request(`/reminders/${id}`, { method: 'PUT', body: data }),
    delete: (id) => Api.request(`/reminders/${id}`, { method: 'DELETE' })
  },

  // Assistance Endpoints (Cognitive Difficulty Profiling & Adaptive Assistance)
  assistance: {
    recordEvent: (data) => Api.request('/assistance/events', { method: 'POST', body: data }),
    getEvents: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return Api.request(`/assistance/events${q ? `?${q}` : ''}`);
    },
    submitFeedback: (data) => Api.request('/assistance/feedback', { method: 'POST', body: data }),
    getProfile: (days = 7) => Api.request(`/assistance/profile?days=${days}`),
    query: (queryText, level = null) => Api.request('/assistance/query', { method: 'POST', body: { query: queryText, level } })
  },

  // Phase 3: Multimodal AI & Intelligent Memory Engine
  ai: {
    chat: (message, options = {}) => Api.request('/ai/chat', {
      method: 'POST',
      body: {
        message,
        language: options.language || 'en',
        imageBase64: options.imageBase64 || null,
        imageMime: options.imageMime || 'image/jpeg',
        responseStyle: options.responseStyle || options.response_style || 'contextual'
      }
    }),
    searchMemories: (q, limit = 5, verifiedOnly = false) => Api.request(`/ai/rag/search?q=${encodeURIComponent(q)}&limit=${limit}&verifiedOnly=${verifiedOnly}`),
    getGraph: () => Api.request('/ai/graph'),
    queryGraph: (q) => Api.request(`/ai/graph/query?q=${encodeURIComponent(q)}`),
    getConnectedMemories: (entity) => Api.request(`/ai/graph/connected-memories?entity=${encodeURIComponent(entity)}`),
    getGraphDuplicates: () => Api.request('/ai/graph/duplicates'),
    correctGraphEdge: (data) => Api.request('/ai/graph/correct-edge', { method: 'POST', body: data }),
    mergeGraphNodes: (data) => Api.request('/ai/graph/merge', { method: 'POST', body: data }),
    recognizeFace: (data) => Api.request('/ai/face-recognize', { method: 'POST', body: data }),
    enrollFace: (data) => Api.request('/ai/face-enroll', { method: 'POST', body: data }),
    detectObjects: (data) => Api.request('/ai/object-detect', { method: 'POST', body: data }),
    transcribeVoice: (data) => Api.request('/ai/voice-transcribe', { method: 'POST', body: data }),
    getVoiceConfig: () => Api.request('/ai/voice-config'),
    multimodalQuery: (data) => Api.request('/ai/multimodal-query', { method: 'POST', body: data }),
    getMetrics: () => Api.request('/ai/metrics')
  },

  // Caregiver Endpoints
  caregiver: {
    getDashboard: () => Api.request('/caregiver/dashboard'),
    getPatient: (id) => Api.request(`/caregiver/patient/${id}`),
    getActivity: () => Api.request('/caregiver/activity'),
    getContributions: () => Api.request('/caregiver/contributions'),
    getVerificationQueue: () => Api.request('/caregiver/verification-queue'),
    managePermissions: (data) => Api.request('/caregiver/permissions', { method: 'POST', body: data }),
    getAuditHistory: () => Api.request('/caregiver/audit-history'),
    getInsights: () => Api.request('/caregiver/insights')
  },

  // Phase 6: Daily Life Support & Routines
  dailyAssistance: {
    getOverview: (date = null) => Api.request(`/daily-assistance/overview${date ? `?date=${encodeURIComponent(date)}` : ''}`),
    getUpcoming: () => Api.request('/daily-assistance/upcoming'),
    updatePreferences: (data) => Api.request('/daily-assistance/preferences', { method: 'POST', body: data }),
    queryContextual: (query, previous_context = null) => Api.request('/daily-assistance/query', { method: 'POST', body: { query, previous_context } })
  },

  routines: {
    getAll: (date = null) => Api.request(`/routines${date ? `?date=${encodeURIComponent(date)}` : ''}`),
    getOne: (id) => Api.request(`/routines/${id}`),
    create: (data) => Api.request('/routines', { method: 'POST', body: data }),
    update: (id, data) => Api.request(`/routines/${id}`, { method: 'PUT', body: data }),
    delete: (id) => Api.request(`/routines/${id}`, { method: 'DELETE' }),
    markComplete: (id, data = {}) => Api.request(`/routines/${id}/complete`, { method: 'POST', body: data }),
    getHistory: () => Api.request('/routines/history')
  },

  smartReminders: {
    getAll: (status = null) => Api.request(`/smart-reminders${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    getOne: (id) => Api.request(`/smart-reminders/${id}`),
    create: (data) => Api.request('/smart-reminders', { method: 'POST', body: data }),
    update: (id, data) => Api.request(`/smart-reminders/${id}`, { method: 'PUT', body: data }),
    dismiss: (id) => Api.request(`/smart-reminders/${id}/dismiss`, { method: 'POST' }),
    delete: (id) => Api.request(`/smart-reminders/${id}`, { method: 'DELETE' })
  },

  personalization: {
    getProfile: () => Api.request('/personalization/profile'),
    updateProfile: (data) => Api.request('/personalization/profile', { method: 'PUT', body: data }),
    getPreferences: () => Api.request('/personalization/preferences'),
    updatePreferences: (data) => Api.request('/personalization/preferences', { method: 'PUT', body: data }),
    getAssistancePatterns: () => Api.request('/personalization/assistance-patterns')
  },

  familyNetwork: {
    getNetwork: () => Api.request('/family-network'),
    getPersonMemories: (personId) => Api.request(`/family-network/${personId}/memories`)
  },

  memoryJournal: {
    getJournal: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return Api.request(`/memory-journal${q ? `?${q}` : ''}`);
    },
    createEntry: (data) => Api.request('/memory-journal', { method: 'POST', body: data }),
    updateEntry: (id, data) => Api.request(`/memory-journal/${id}`, { method: 'PUT', body: data }),
    deleteEntry: (id) => Api.request(`/memory-journal/${id}`, { method: 'DELETE' })
  },

  notifications: {
    getAll: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return Api.request(`/notifications${q ? `?${q}` : ''}`);
    },
    create: (data) => Api.request('/notifications', { method: 'POST', body: data }),
    markRead: (id) => Api.request(`/notifications/${id}/read`, { method: 'POST' }),
    markAllRead: () => Api.request('/notifications/read-all', { method: 'POST' }),
    dismiss: (id) => Api.request(`/notifications/${id}/dismiss`, { method: 'POST' }),
    delete: (id) => Api.request(`/notifications/${id}`, { method: 'DELETE' })
  },

  // Phase 7: Predictive Assistance & Personalization
  predictive: {
    getAssistance: (limit = 5) => Api.request(`/predictive/assistance?limit=${limit}`),
    getPreferences: () => Api.request('/predictive/preferences'),
    updatePreferences: (data) => Api.request('/predictive/preferences', { method: 'PUT', body: data }),
    dismiss: (id) => Api.request(`/predictive/${id}/dismiss`, { method: 'POST' }),
    accept: (id) => Api.request(`/predictive/${id}/accept`, { method: 'POST' })
  },

  // Phase 7: Environmental Context & Scene Analysis
  environment: {
    analyze: (data) => Api.request('/environment/analyze', { method: 'POST', body: data }),
    getHistory: (limit = 20) => Api.request(`/environment/history?limit=${limit}`)
  },

  // Phase 7: Personal Memory Graph & Connections
  memoryConnections: {
    get: (id) => Api.request(`/memory-connections/${id}`),
    search: (q) => Api.request(`/memory-connections/search?q=${encodeURIComponent(q)}`)
  },

  // Phase 7: Intelligent Timeline & Multiscale Views
  intelligentTimeline: {
    get: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return Api.request(`/intelligent-timeline${q ? `?${q}` : ''}`);
    },
    getDetail: (id) => Api.request(`/intelligent-timeline/${id}`),
    getRecovery: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return Api.request(`/intelligent-timeline/recovery${q ? `?${q}` : ''}`);
    },
    logAutonomy: (data) => Api.request('/intelligent-timeline/recovery/log-autonomy', { method: 'POST', body: data })
  },

  // Phase 7: Recurring Object Context & 3-Way Distinction
  objectContext: {
    get: (id) => Api.request(`/object-context/${id}`),
    getFrequentLocations: () => Api.request('/object-context/frequent-locations'),
    correctLocation: (id, data) => Api.request(`/object-context/${id}/correct`, { method: 'POST', body: data })
  },

  // Phase 7: Conversation Context & Coreference
  conversation: {
    getContext: () => Api.request('/conversation/context'),
    updateContext: (data) => Api.request('/conversation/context', { method: 'POST', body: data }),
    reset: () => Api.request('/conversation/context', { method: 'DELETE' })
  },

  // Phase 7: Uncertainty Management & Disambiguation
  uncertainty: {
    getReviewQueue: () => Api.request('/uncertainty/review'),
    check: (data) => Api.request('/uncertainty/check', { method: 'POST', body: data }),
    resolve: (id, data) => Api.request(`/uncertainty/${id}/resolve`, { method: 'POST', body: data })
  },

  // Phase 7: Natural Language Memory Search
  memorySearch: {
    query: (query, options = {}) => Api.request('/memory-search/query', { method: 'POST', body: { query, ...options } })
  },

  // Dashboard Endpoints
  dashboard: {
    getSummary: () => Api.request('/dashboard/summary'),
    getRecentActivity: () => Api.request('/dashboard/recent-activity')
  },

  // Settings Endpoints
  settings: {
    get: () => Api.request('/settings'),
    update: (data) => Api.request('/settings', { method: 'PUT', body: data }),
    deleteData: () => Api.request('/settings/data', { method: 'DELETE' }),
    getCaregivers: () => Api.request('/settings/caregivers'),
    authorizeCaregiver: (email) => Api.request('/settings/caregivers', { method: 'POST', body: { caregiver_email: email } }),
    revokeCaregiver: (id) => Api.request(`/settings/caregivers/${id}`, { method: 'DELETE' })
  },

  // Phase 9: Family Memory Tree
  familyTree: {
    getTree: () => Api.request('/family-tree'),
    getProfile: (personId) => Api.request(`/family-tree/${personId}`),
    getMemories: (personId, limit = 50) => Api.request(`/family-tree/${personId}/memories?limit=${limit}`),
    getPhotos: (personId, limit = 50) => Api.request(`/family-tree/${personId}/photos?limit=${limit}`),
    getEvents: (personId) => Api.request(`/family-tree/${personId}/events`),
    getConnections: (personId) => Api.request(`/family-tree/${personId}/connections`),
    searchMemories: (personId, queryText, language = 'en') => Api.request(`/family-tree/${personId}/search`, {
      method: 'POST',
      body: { queryText, language }
    }),
    addMember: (data) => Api.request('/family-tree/members', { method: 'POST', body: data }),
    updateMember: (personId, data) => Api.request(`/family-tree/members/${personId}`, { method: 'PUT', body: data }),
    deleteMember: (personId) => Api.request(`/family-tree/members/${personId}`, { method: 'DELETE' }),
    addRelationship: (data) => Api.request('/family-tree/relationships', { method: 'POST', body: data }),
    deleteRelationship: (relationshipId) => Api.request(`/family-tree/relationships/${relationshipId}`, { method: 'DELETE' }),
    addPersonMemory: (personId, data) => Api.request(`/family-tree/${personId}/memories`, { method: 'POST', body: data })
  },

  // Family Meetings Management
  familyMeetings: {
    getMeetings: (params = {}) => {
      const query = new URLSearchParams(params).toString();
      return Api.request(`/family-meetings${query ? '?' + query : ''}`);
    },
    getMeeting: (id) => Api.request(`/family-meetings/${id}`),
    createMeeting: (data) => Api.request('/family-meetings', { method: 'POST', body: data }),
    updateMeeting: (id, data) => Api.request(`/family-meetings/${id}`, { method: 'PUT', body: data }),
    deleteMeeting: (id) => Api.request(`/family-meetings/${id}`, { method: 'DELETE' })
  },

  // Voice-Based Object Location Memory System
  voiceObjectLocation: {
    interpret: (transcript, language = 'en') => Api.request('/objects/voice/interpret', {
      method: 'POST',
      body: { transcript, language }
    }),
    confirmSave: (data) => Api.request('/objects/voice/confirm-save', {
      method: 'POST',
      body: data
    }),
    query: (objectNameOrText, language = 'en') => Api.request('/objects/voice/query', {
      method: 'POST',
      body: typeof objectNameOrText === 'string'
        ? { queryText: objectNameOrText, language }
        : { ...objectNameOrText, language }
    }),
    getHistory: (objectName = null, limit = 30) => {
      const q = objectName ? `?objectName=${encodeURIComponent(objectName)}&limit=${limit}` : `?limit=${limit}`;
      return Api.request(`/objects/voice/history${q}`);
    },
    getLatest: () => Api.request('/objects/voice/latest'),
    correct: (data) => Api.request('/objects/voice/correct', {
      method: 'POST',
      body: data
    })
  },

  voiceMemory: {
    store: (data) => Api.request('/voice-memory/store', { method: 'POST', body: data }),
    query: (queryText, language = 'en') => Api.request('/voice-memory/query', { method: 'POST', body: { queryText, language } }),
    getHistory: (objectName = null, limit = 30) => {
      const q = objectName ? `?objectName=${encodeURIComponent(objectName)}&limit=${limit}` : `?limit=${limit}`;
      return Api.request(`/voice-memory/history${q}`);
    },
    getLatest: () => Api.request('/voice-memory/latest'),
    updateLocation: (id, data) => Api.request(`/voice-memory/location/${id}`, { method: 'PUT', body: data }),
    interpret: (transcript, language = 'en') => Api.request('/voice-memory/interpret', { method: 'POST', body: { transcript, language } })
  }
};

window.Api = Api;
