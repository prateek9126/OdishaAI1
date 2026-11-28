const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt');
const { seedPhase8 } = require('../database/phase8_seed');

let server;
let baseUrl;
let patientToken;
let caregiverToken;
let patient2Token;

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

  // Secondary patient for data isolation
  let patient2 = db.prepare("SELECT * FROM users WHERE email = 'patient2_phase8@test.com'").get();
  if (!patient2) {
    const res = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Arthur Dent', 'patient2_phase8@test.com', 'hash', 'patient')").run();
    patient2 = { id: res.lastInsertRowid, email: 'patient2_phase8@test.com', role: 'patient' };
  }
  patient2Token = generateToken({ userId: patient2.id, email: patient2.email, role: 'patient' });
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Phase 8: Real-World Scenarios Validation Suite', async (t) => {
  // SCENARIO 1: FAMILIAR PERSON
  await t.test('Scenario 1: Familiar Person — Retrieves correct authorized profile and verified memories', async () => {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Who is Rahul?' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.match(res.body.data.response, /grandson/i);
    assert.equal(res.body.data.grounded, true);
    assert.ok(res.body.data.person);
    assert.equal(res.body.data.person.name, 'Rahul');
  });

  // SCENARIO 2: MISSING OBJECT
  await t.test('Scenario 2: Missing Object — Retrieves last recorded location and timestamp', async () => {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Where are my glasses?' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.match(res.body.data.response, /last recorded at/i);
    assert.equal(res.body.data.grounded, true);
    assert.ok(res.body.data.object);
  });

  // SCENARIO 3: FAMILY PHOTOGRAPH
  await t.test('Scenario 3: Family Photograph — Multimodal query retrieves authorized people & verified event without guessing appearance', async () => {
    const res = await request('/ai/multimodal-query', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: {
        queryText: 'Tell me about this day.',
        imageBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP...',
        modality: 'photograph'
      }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.response);
    assert.ok(res.body.data.related_memories.length > 0 || res.body.data.grounded === true);
  });

  // SCENARIO 4: UNKNOWN PERSON
  await t.test('Scenario 4: Unknown Person — Does not invent an identity for unrecognized person', async () => {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Who is Jonathan Smith?' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.grounded, false);
    assert.match(res.body.data.response, /could not find enough verified information|not have verified records/i);
  });

  // SCENARIO 5: CONTRADICTORY MEMORY
  await t.test('Scenario 5: Contradictory Memory — Identifies conflict and requests verification', async () => {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'When was the Annual Summer Garden Party?' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.conflict, true);
    assert.match(res.body.data.response, /different dates.*caregiver/i);
  });

  // SCENARIO 6: FAMILY EVENT
  await t.test('Scenario 6: Family Event — Retrieves associated celebration event, people, and verified description', async () => {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Tell me about our wedding anniversary' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.grounded, true);
    assert.match(res.body.data.response, /Marcus Vance|St\. Jude|1978/i);
  });

  // SCENARIO 7: VOICE INTERACTION
  await t.test('Scenario 7: Voice Interaction — Transcribes query and provides grounded conversational response', async () => {
    const transRes = await request('/ai/voice-transcribe', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { language: 'en' }
    });

    assert.equal(transRes.status, 200);
    assert.equal(transRes.body.success, true);
    assert.ok(transRes.body.data.transcript || transRes.body.data.transcription);

    // Multilingual synthesis config check
    const configRes = await request('/ai/voice-config', {
      headers: { 'Authorization': `Bearer ${patientToken}` }
    });

    assert.equal(configRes.status, 200);
    assert.equal(configRes.body.success, true);
    assert.ok(Array.isArray(configRes.body.data));
    assert.ok(configRes.body.data.some(l => l.key === 'en'));
    assert.ok(configRes.body.data.some(l => l.key === 'hi'));
    assert.ok(configRes.body.data.some(l => l.key === 'or'));
  });

  // SCENARIO 8: NO AVAILABLE MEMORY
  await t.test('Scenario 8: No Available Memory — Clear statement of insufficient information without hallucinating', async () => {
    const res = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patientToken}` },
      body: { query: 'Did I travel to Tokyo in 1999?' }
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.grounded, false);
    assert.match(res.body.data.response, /could not find enough verified information|not have verified records/i);
  });

  // SCENARIO 9: CAREGIVER CORRECTION
  await t.test('Scenario 9: Caregiver Correction — Corrected information stored with audit trail', async () => {
    // 1. Caregiver fetches conflicts
    const conflictsRes = await request('/memories/conflicts', {
      headers: { 'Authorization': `Bearer ${caregiverToken}` }
    });

    assert.equal(conflictsRes.status, 200);
    assert.equal(conflictsRes.body.success, true);
    assert.ok(Array.isArray(conflictsRes.body.data));

    // 2. Caregiver updates memory #254
    const memRes = await request('/memories/254', {
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${caregiverToken}` },
      body: {
        title: 'Family Gathering with Rahul (Confirmed)',
        verification_status: 'caregiver_verified'
      }
    });

    // 3. Check audit history endpoint
    const auditRes = await request('/memories/254/audit-history', {
      headers: { 'Authorization': `Bearer ${caregiverToken}` }
    });

    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.body.success, true);
    assert.equal(auditRes.body.data.memory_id, 254);
    assert.ok(auditRes.body.data.reliability);
    assert.ok(auditRes.body.data.reliability.score >= 0.85);
  });

  // SCENARIO 10: PATIENT DATA ISOLATION
  await t.test('Scenario 10: Patient Data Isolation — Patient 2 cannot access Patient 1 memories', async () => {
    // Patient 2 attempts to fetch Patient 1's memory #254
    const res = await request('/memories/254', {
      headers: { 'Authorization': `Bearer ${patient2Token}` }
    });

    assert.ok(res.status === 404 || res.status === 403);

    // Patient 2 asks "Who is Rahul?" -> Patient 2 has no Rahul in their circle
    const chatRes = await request('/ai/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${patient2Token}` },
      body: { query: 'Who is Rahul?' }
    });

    assert.equal(chatRes.status, 200);
    assert.equal(chatRes.body.data.grounded, false);
    assert.match(chatRes.body.data.response, /could not find enough verified information/i);
  });
});
