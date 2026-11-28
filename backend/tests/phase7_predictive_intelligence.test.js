const test = require('node:test');
const assert = require('node:assert');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');
const RecurringObjectService = require('../src/services/RecurringObjectService');
const ConversationMemoryService = require('../src/services/ConversationMemoryService');
const UncertaintyManagementService = require('../src/services/UncertaintyManagementService');

let server;
let baseUrl;
let patientToken;
let caregiverToken;
let patientUserId;
let patientId;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  // 1. Authenticate Eleanor Vance (Patient)
  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  patientToken = pLogin.body.data.token;
  patientUserId = pLogin.body.data.user.id;
  patientId = pLogin.body.data.patient_profile ? pLogin.body.data.patient_profile.id : 1;

  // 2. Authenticate Sarah Jenkins (Caregiver)
  const cgLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'sarah.jenkins@example.com', password: 'DemoPassword123!' }
  });
  caregiverToken = cgLogin.body.data.token;
});

test.after(async () => {
  await new Promise(resolve => server.close(resolve));
});

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(baseUrl + path);
    const reqOptions = {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    const req = require('node:http').request(url, reqOptions, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let body;
        try {
          body = JSON.parse(data);
        } catch (e) {
          body = data;
        }
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(JSON.stringify(options.body));
    }
    req.end();
  });
}

// -----------------------------------------------------------------------------
// Test 1: Predictive Cognitive Intelligence Suggestions
// -----------------------------------------------------------------------------
test('Phase 7: Predictive Assistance — Generates grounded suggestions & supports dismissal', async () => {
  const res = await request('/predictive/assistance?limit=5', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.enabled, true);
  assert.ok(Array.isArray(res.body.data.suggestions));
  assert.ok(res.body.data.disclaimer.includes('does not diagnose'));

  // Test suggestion dismissal if suggestions exist
  if (res.body.data.suggestions.length > 0) {
    const suggId = res.body.data.suggestions[0].id;
    const dismissRes = await request(`/predictive/${suggId}/dismiss`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.strictEqual(dismissRes.status, 200);
    assert.strictEqual(dismissRes.body.data.dismissed, true);
  }
});

// -----------------------------------------------------------------------------
// Test 2: Predictive Assistance Preferences
// -----------------------------------------------------------------------------
test('Phase 7: Predictive Assistance Preferences — Read and update preferences', async () => {
  const getRes = await request('/predictive/preferences', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(getRes.status, 200);
  assert.strictEqual(typeof getRes.body.data.enabled, 'boolean');

  const updateRes = await request('/predictive/preferences', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      enabled: true,
      lead_time_minutes: 45
    }
  });
  assert.strictEqual(updateRes.status, 200);
  assert.strictEqual(updateRes.body.data.lead_time_minutes, 45);
});

// -----------------------------------------------------------------------------
// Test 3: Environmental Context Analysis & History
// -----------------------------------------------------------------------------
test('Phase 7: Environmental Scene Analysis — Explicit camera trigger & scan history', async () => {
  const analyzeRes = await request('/environment/analyze', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      roomHint: 'Living Room Side Table'
    }
  });

  assert.strictEqual(analyzeRes.status, 200);
  assert.strictEqual(analyzeRes.body.success, true);
  assert.ok(analyzeRes.body.data.scene_description);
  assert.strictEqual(analyzeRes.body.data.room_hint, 'Living Room Side Table');
  assert.ok(analyzeRes.body.data.disclaimer.includes('explicitly activated'));

  // Fetch scan history
  const historyRes = await request('/environment/history?limit=10', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(historyRes.status, 200);
  assert.ok(Array.isArray(historyRes.body.data));
  assert.ok(historyRes.body.data.length >= 1);
});

// -----------------------------------------------------------------------------
// Test 4: Three-Way Object Location Distinction
// -----------------------------------------------------------------------------
test('Phase 7: Three-Way Location Distinction — Current detection vs last recorded vs most frequent', async () => {
  // Find or use Reading Glasses (Object #1)
  const res = await request('/object-context/1', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  const data = res.body.data;

  // Verify all three distinct location components are present
  assert.ok(data.current_camera_detection !== undefined);
  assert.ok(data.last_recorded_location !== undefined);
  assert.ok(data.most_frequent_location !== undefined);
  assert.ok(data.distinction_narrative.length > 0);
  assert.ok(data.disclaimer.includes('strictly distinguishes'));
});

// -----------------------------------------------------------------------------
// Test 5: Recurring Object Habituated Location Calculations
// -----------------------------------------------------------------------------
test('Phase 7: Recurring Object Locations — Calculates habitual frequency from history', async () => {
  const frequentRes = await request('/object-context/frequent-locations', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(frequentRes.status, 200);
  assert.ok(Array.isArray(frequentRes.body.data));
  assert.ok(frequentRes.body.data.length > 0);

  const item = frequentRes.body.data[0];
  assert.ok(item.object_name);
  assert.ok(item.current_location !== undefined);
  assert.ok(item.most_frequent_location !== undefined);
});

// -----------------------------------------------------------------------------
// Test 6: Caregiver Location Correction
// -----------------------------------------------------------------------------
test('Phase 7: Caregiver Location Correction — Records explicit correction with audit trail', async () => {
  const correctRes = await request('/object-context/1/correct', {
    method: 'POST',
    headers: { Authorization: `Bearer ${caregiverToken}` },
    body: {
      newLocation: 'Top Drawer of Master Bedroom Nightstand',
      notes: 'Caregiver Sarah verified reading glasses placed inside top drawer.'
    }
  });

  assert.strictEqual(correctRes.status, 200);
  assert.strictEqual(correctRes.body.success, true);
  assert.strictEqual(correctRes.body.data.last_recorded_location.location, 'Top Drawer of Master Bedroom Nightstand');
});

// -----------------------------------------------------------------------------
// Test 7: Personal Memory Graph Deep Connection Retrieval
// -----------------------------------------------------------------------------
test('Phase 7: Personal Memory Connections — Retrieves multi-entity connection graph for memory', async () => {
  const res = await request('/memory-connections/1', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  const data = res.body.data;

  assert.ok(data.memory);
  assert.ok(Array.isArray(data.connected_people));
  assert.ok(Array.isArray(data.connected_objects));
  assert.ok(Array.isArray(data.adjacent_events));
  assert.ok(data.grounded_in_sqlite);
});

// -----------------------------------------------------------------------------
// Test 8: Multi-Entity Connection Search
// -----------------------------------------------------------------------------
test('Phase 7: Connected Memory Clusters — Search across people, objects, and memories', async () => {
  const res = await request('/memory-connections/search?q=Sarah', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.body.data.total_people_found >= 1 || res.body.data.total_memories_found >= 1);
  assert.ok(Array.isArray(res.body.data.connected_clusters));
});

// -----------------------------------------------------------------------------
// Test 9: Multi-Scale Intelligent Timeline Views
// -----------------------------------------------------------------------------
test('Phase 7: Intelligent Timeline — Multi-scale views (all, milestones) and uncertainty labeling', async () => {
  // 1. All events view
  const allRes = await request('/intelligent-timeline?view=all', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(allRes.status, 200);
  assert.strictEqual(allRes.body.success, true);
  assert.ok(Array.isArray(allRes.body.data.events));
  assert.ok(allRes.body.data.stats.total_events > 0);
  assert.ok(allRes.body.data.disclaimer.includes('without algorithmic hallucination'));

  // 2. Milestones view
  const milestoneRes = await request('/intelligent-timeline?view=milestones', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(milestoneRes.status, 200);
  assert.ok(Array.isArray(milestoneRes.body.data.events));

  // 3. Event Detail Node
  if (allRes.body.data.events.length > 0) {
    const firstEventId = allRes.body.data.events[0].id;
    const detailRes = await request(`/intelligent-timeline/${firstEventId}`, {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.strictEqual(detailRes.status, 200);
    assert.ok(detailRes.body.data.event);
  }
});

// -----------------------------------------------------------------------------
// Test 10: Multi-Turn Conversation Coreference Resolution
// -----------------------------------------------------------------------------
test('Phase 7: Multi-Turn Coreference Resolution — Resolves pronouns across conversation turns', async () => {
  // Clear context first
  await request('/conversation/context', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  // Turn 1: Ask about Leo Jenkins
  const turn1 = await request('/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { message: 'Who is Leo Jenkins?' }
  });
  assert.strictEqual(turn1.status, 200);
  assert.strictEqual(turn1.body.data.grounded, true);

  // Turn 2: Follow-up using pronoun "he"
  const turn2 = await request('/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { message: 'When did he visit me last?' }
  });

  assert.strictEqual(turn2.status, 200);
  // effective_query should have resolved "he" to "Leo Jenkins"
  assert.ok(turn2.body.data.effective_query.includes('Leo Jenkins'));
});

// -----------------------------------------------------------------------------
// Test 11: Ambiguous Entity Disambiguation & Uncertainty Handling
// -----------------------------------------------------------------------------
test('Phase 7: Uncertainty Management — Clarification prompt when ambiguous person queried', async () => {
  const db = getDatabase();

  // Insert two test individuals sharing first name "Vikram"
  const p1 = db.prepare(`
    INSERT INTO people (patient_id, name, relationship, description, verification_status)
    VALUES (?, ?, ?, ?, ?)
  `).run(patientId, 'Vikram Malhotra', 'Accountant & Tax Advisor', 'Assists with annual retirement documentation', 'caregiver_verified');

  const p2 = db.prepare(`
    INSERT INTO people (patient_id, name, relationship, description, verification_status)
    VALUES (?, ?, ?, ?, ?)
  `).run(patientId, 'Vikram Sen', 'High School Chemistry Teacher (1975-1990)', 'Former teaching colleague and fellow gardener', 'caregiver_verified');

  try {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { message: 'Tell me about Vikram' }
    });

    assert.strictEqual(res.status, 200);
    // Should NOT fabricate; must ask clarification
    assert.strictEqual(res.body.data.is_clarification, true);
    assert.strictEqual(res.body.data.uncertainty_type, 'ambiguous_entity');
    assert.ok(res.body.data.clarification_candidates.length >= 2);
    assert.ok(res.body.data.response.includes('Vikram Malhotra') || res.body.data.response.includes('Vikram Sen'));
  } finally {
    db.prepare('DELETE FROM people WHERE id IN (?, ?)').run(p1.lastInsertRowid, p2.lastInsertRowid);
  }
});

// -----------------------------------------------------------------------------
// Test 12: Caregiver Uncertainty Queue & Resolution
// -----------------------------------------------------------------------------
test('Phase 7: Caregiver Uncertainty Queue — Review queue retrieval & resolution', async () => {
  const db = getDatabase();

  // Create an uncertainty record for testing
  const rec = db.prepare(`
    INSERT INTO uncertainty_records (patient_id, uncertainty_type, query_or_context, details, clarification_prompt, resolution_status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    patientId,
    'missing_memory',
    'Where is my vintage brass fountain pen?',
    'No matching belonging records found in database',
    'I checked verified records and could not find information about your brass fountain pen.',
    'pending'
  );
  const recordId = rec.lastInsertRowid;

  try {
    // Caregiver retrieves review queue
    const queueRes = await request('/uncertainty/review', {
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    assert.strictEqual(queueRes.status, 200);
    assert.ok(queueRes.body.data.records.some(r => r.id === recordId));

    // Caregiver resolves uncertainty with notes
    const resolveRes = await request(`/uncertainty/${recordId}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: {
        status: 'resolved_by_caregiver',
        notes: 'Fountain pen was gifted to grandson Leo last Christmas. Memory verified by Sarah.'
      }
    });

    assert.strictEqual(resolveRes.status, 200);
    assert.strictEqual(resolveRes.body.data.status, 'resolved_by_caregiver');
  } finally {
    db.prepare('DELETE FROM uncertainty_records WHERE id = ?').run(recordId);
  }
});

// -----------------------------------------------------------------------------
// Test 13: Personalized Communication Styles
// -----------------------------------------------------------------------------
test('Phase 7: Communication Styles — Simple vs Detailed AI response output', async () => {
  // 1. Simple response style
  const simpleRes = await request('/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      message: 'Who is Sarah Jenkins?',
      responseStyle: 'simple'
    }
  });

  assert.strictEqual(simpleRes.status, 200);
  assert.strictEqual(simpleRes.body.data.response_style, 'simple');
  assert.ok(simpleRes.body.data.response.length > 0);

  // 2. Detailed response style
  const detailedRes = await request('/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      message: 'Who is Sarah Jenkins?',
      responseStyle: 'detailed'
    }
  });

  assert.strictEqual(detailedRes.status, 200);
  assert.strictEqual(detailedRes.body.data.response_style, 'detailed');
  assert.ok(detailedRes.body.data.evidence.length > 0);
});

// -----------------------------------------------------------------------------
// Test 14: Caregiver Factual Operational Insights
// -----------------------------------------------------------------------------
test('Phase 7: Caregiver Operational Insights — Compiles factual assistance and belonging metrics', async () => {
  const res = await request('/caregiver/insights', {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  const data = res.body.data;

  assert.ok(Array.isArray(data.frequent_assistance_categories));
  assert.ok(Array.isArray(data.frequently_searched_objects));
  assert.ok(Array.isArray(data.pending_uncertainties));
  assert.ok(data.disclaimer.includes('No clinical diagnostic risk scores'));
});

// -----------------------------------------------------------------------------
// Test 15: Unified Natural-Language Memory Search
// -----------------------------------------------------------------------------
test('Phase 7: Natural-Language Search — Unified search across belongings, people & memories', async () => {
  // Query 1: Object search
  const objSearchRes = await request('/memory-search/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { query: 'Where did I last keep my reading glasses?' }
  });

  assert.strictEqual(objSearchRes.status, 200);
  assert.strictEqual(objSearchRes.body.success, true);
  assert.ok(objSearchRes.body.data.results.length > 0);
  assert.strictEqual(objSearchRes.body.data.results[0].type, 'object');

  // Query 2: Person / Event search
  const memSearchRes = await request('/memory-search/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { query: 'Sarah' }
  });

  assert.strictEqual(memSearchRes.status, 200);
  assert.ok(memSearchRes.body.data.results.length > 0);
});

// -----------------------------------------------------------------------------
// Test 16: Data Isolation & Access Controls for Phase 7
// -----------------------------------------------------------------------------
test('Phase 7: Access Control & Isolation — Unauthenticated requests rejected', async () => {
  const res = await request('/predictive/assistance');
  assert.strictEqual(res.status, 401);

  const envRes = await request('/environment/analyze', { method: 'POST' });
  assert.strictEqual(envRes.status, 401);

  const uncertRes = await request('/uncertainty/review');
  assert.strictEqual(uncertRes.status, 401);
});
