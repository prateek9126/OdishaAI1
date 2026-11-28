const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt');
const { seedPhase8 } = require('../database/phase8_seed');
const ConversationMemoryService = require('../src/services/ConversationMemoryService');
const MemoryConflictResolutionService = require('../src/services/MemoryConflictResolutionService');
const GeminiService = require('../src/services/GeminiService');

let server;
let baseUrl;
let patientToken;
let caregiverToken;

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

    const req = http.request(url, reqOptions, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let body;
        try {
          body = JSON.parse(data);
        } catch (e) {
          body = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body
        });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(JSON.stringify(options.body));
    }
    req.end();
  });
}

test.before(async () => {
  const db = getDatabase();
  seedPhase8(db);

  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  patientToken = generateToken({ userId: 1, email: 'eleanor.vance@example.com', role: 'patient' });
  caregiverToken = generateToken({ userId: 2, email: 'sarah.jenkins@example.com', role: 'caregiver' });
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Phase 8: Advanced AI Intelligence & Multimodal Reasoning Suite', async (t) => {
  // 1. Multi-Turn Conversational Memory & Coreference
  await t.test('Multi-Turn Dialogue: 3-turn sequence (Who is Rahul -> When did he visit -> What did we do)', async () => {
    await ConversationMemoryService.resetContext(1);

    // Turn 1
    const t1 = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Who is Rahul?' }
    });
    assert.equal(t1.status, 200);
    assert.match(t1.body.data.response, /grandson/i);

    // Turn 2
    const t2 = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'When did he last visit?' }
    });
    assert.equal(t2.status, 200);
    assert.equal(t2.body.data.resolved_references, true);
    assert.match(t2.body.data.effective_query, /Rahul/i);
    assert.match(t2.body.data.response, /12 November/i);

    // Turn 3
    const t3 = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'What did we do?' }
    });
    assert.equal(t3.status, 200);
    assert.equal(t3.body.data.resolved_references, true);
    assert.match(t3.body.data.response, /family gathering/i);
    assert.match(t3.body.data.response, /photograph/i);
  });

  // 2. Intelligent Memory Discovery Hub
  await t.test('Memory Discovery: Generates structured discovery lenses from verified records', async () => {
    const res = await request('/memories/discovery', {
      headers: { 'Authorization': `Bearer ${patientToken}` }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    const hub = res.body.data;
    assert.ok(hub.total_memories_discovered > 0);
    assert.ok(Array.isArray(hub.by_family_member));
    assert.ok(Array.isArray(hub.by_month));
    assert.ok(Array.isArray(hub.celebrations));
    assert.ok(Array.isArray(hub.photo_collections));
    assert.ok(Array.isArray(hub.milestones));
    assert.match(hub.disclaimer, /stored, verified records/i);
  });

  // 3. Memory Duplicate Detection & Reliability
  await t.test('Memory Accuracy: Detects duplicates and calculates reliability scores', async () => {
    const dupRes = await request('/memories/duplicates', {
      headers: { 'Authorization': `Bearer ${caregiverToken}` }
    });

    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.success, true);
    assert.ok(Array.isArray(dupRes.body.data));

    // Test reliability scoring function directly
    const highRel = MemoryConflictResolutionService.getSourceReliability({
      verification_status: 'caregiver_verified',
      source_type: 'physician_prescription'
    });
    assert.equal(highRel.grade, 'HIGH');
    assert.ok(highRel.score >= 0.85);

    const unverifiedRel = MemoryConflictResolutionService.getSourceReliability({
      verification_status: 'unverified',
      source_type: 'patient_report'
    });
    assert.equal(unverifiedRel.grade, 'LOW');
    assert.ok(unverifiedRel.score <= 0.40);
  });

  // 4. Personalized AI Assistance Modes
  await t.test('Personalization: Supports Simple, Contextual, and Detailed response styles', async () => {
    // Simple Mode: Brief 1-2 sentence response
    const simpleRes = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Who is Rahul?', responseStyle: 'simple' }
    });

    assert.equal(simpleRes.status, 200);
    assert.equal(simpleRes.body.data.response_style, 'simple');
    assert.ok(simpleRes.body.data.response.length < 150);

    // Detailed Mode: Includes additional descriptive and verification details
    const detailedRes = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Who is Rahul?', responseStyle: 'detailed' }
    });

    assert.equal(detailedRes.status, 200);
    assert.equal(detailedRes.body.data.response_style, 'detailed');
    assert.match(detailedRes.body.data.response, /Verification status/i);

    // Update preferences via API
    const updatePrefsRes = await request('/personalization/preferences', {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: {
        assistance_mode: 'simple',
        preferred_response_length: 'short'
      }
    });

    assert.equal(updatePrefsRes.status, 200);
    assert.equal(updatePrefsRes.body.success, true);
    assert.equal(updatePrefsRes.body.data.preferences.assistance_mode, 'simple');
  });

  // 5. AI Operational Metrics & Caching
  await t.test('Performance & Reliability: Operational telemetry and safe embedding caching', async () => {
    // Metrics endpoint
    const metricsRes = await request('/ai/metrics', {
      headers: { 'Authorization': `Bearer ${caregiverToken}` }
    });

    assert.equal(metricsRes.status, 200);
    assert.equal(metricsRes.body.success, true);
    const m = metricsRes.body.data;
    assert.ok(m.total_requests >= 0);
    assert.ok(typeof m.cache_hits === 'number');
    assert.ok(typeof m.avg_latency_ms === 'number');
    assert.match(m.privacy_note, /No patient memory texts or identities are logged/i);

    // Test embedding cache hit directly
    const t0 = await GeminiService.getEmbedding('family gathering');
    const hitsBefore = GeminiService.metrics.cacheHits;
    const t1 = await GeminiService.getEmbedding('family gathering');
    assert.equal(GeminiService.metrics.cacheHits, hitsBefore + 1);
    assert.deepEqual(t0, t1);
  });

  // 6. Security & Negative Access Control Tests
  await t.test('Security & Isolation: Unauthenticated requests and unauthorized caregiver actions rejected', async () => {
    // No token
    const unauthRes = await request('/memories/discovery');
    assert.equal(unauthRes.status, 401);

    // Patient attempting caregiver-only conflict resolution
    const failRes = await request('/memories/conflicts/1/resolve', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { action: 'verify_primary' }
    });

    assert.equal(failRes.status, 400);
    assert.equal(failRes.body.success, false);
    assert.match(failRes.body.message, /caregiver/i);
  });
});
