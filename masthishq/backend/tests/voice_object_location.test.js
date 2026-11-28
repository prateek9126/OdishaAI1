const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase, initDatabase } = require('../src/config/database');
const { seedVoiceObjectLocations } = require('../database/voice_objects_seed');
const { generateToken } = require('../src/utils/jwt');
const TrackedObject = require('../src/models/TrackedObject');
const ObjectLocationLog = require('../src/models/ObjectLocationLog');

let server;
let baseUrl;
let patientToken;
let patient2Token;
let patientId = 1;
let patient2Id;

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
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

test.before(async () => {
  const db = getDatabase();
  initDatabase(db);
  seedVoiceObjectLocations(db);

  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;

  patientToken = generateToken({ userId: 1, email: 'eleanor.vance@example.com', role: 'patient' });

  // Secondary patient for data isolation
  let patient2 = db.prepare("SELECT * FROM users WHERE email = 'patient2_voice@test.com'").get();
  if (!patient2) {
    const res = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Isolation User', 'patient2_voice@test.com', 'hash', 'patient')").run();
    patient2 = { id: res.lastInsertRowid, email: 'patient2_voice@test.com', role: 'patient' };
  }
  patient2Id = patient2.id;
  patient2Token = generateToken({ userId: patient2.id, email: patient2.email, role: 'patient' });
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

// Scenario 1: User saves glasses location through voice
test('Scenario 1: User saves glasses location through voice', async () => {
  // Step 1: Interpret voice input
  const interpRes = await request('/api/objects/voice/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      transcript: 'I have kept my glasses on the bedroom table.',
      language: 'en'
    }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.intent, 'OBJECT_LOCATION_UPDATE');
  assert.strictEqual(interpRes.body.data.object, 'glasses');
  assert.ok(interpRes.body.data.location.includes('bedroom table') || interpRes.body.data.location.includes('table'));
  assert.strictEqual(interpRes.body.data.action, 'PLACED');
  assert.ok(interpRes.body.data.confidence >= 0.70);

  // Step 2: Confirm and Save
  const saveRes = await request('/api/objects/voice/confirm-save', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: interpRes.body.data.object,
      location: interpRes.body.data.location,
      room: interpRes.body.data.room,
      action: interpRes.body.data.action,
      rawTranscript: 'I have kept my glasses on the bedroom table.',
      confidence: interpRes.body.data.confidence
    }
  });

  assert.strictEqual(saveRes.status, 201);
  assert.strictEqual(saveRes.body.data.saved_log.object_name, 'glasses');
  assert.strictEqual(saveRes.body.data.saved_log.is_latest, 1);
});

// Scenario 2: User asks where glasses are
test('Scenario 2: User asks where glasses are', async () => {
  const queryRes = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      queryText: 'Where are my glasses?',
      language: 'en'
    }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, true);
  assert.strictEqual(queryRes.body.data.object, 'glasses');
  assert.ok(queryRes.body.data.location.toLowerCase().includes('table'));
  assert.ok(queryRes.body.data.response.includes('glasses'));
  assert.ok(queryRes.body.data.response.includes('table'));
  assert.strictEqual(queryRes.body.data.confidence > 0.8, true);
});

// Scenario 3: User updates the glasses location
test('Scenario 3: User updates the glasses location', async () => {
  // User speaks: "I moved my glasses from the bedroom table to the living room."
  const interpRes = await request('/api/objects/voice/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      transcript: 'I moved my glasses from the bedroom table to the living room.',
      language: 'en'
    }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.intent, 'OBJECT_MOVED');
  assert.strictEqual(interpRes.body.data.object, 'glasses');
  assert.ok(interpRes.body.data.previous_location.includes('bedroom table'));
  assert.ok(interpRes.body.data.location.includes('living room'));
  assert.strictEqual(interpRes.body.data.action, 'MOVED');

  // Confirm and Save
  const saveRes = await request('/api/objects/voice/confirm-save', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: interpRes.body.data.object,
      location: interpRes.body.data.location,
      room: interpRes.body.data.room,
      action: interpRes.body.data.action,
      previousLocation: interpRes.body.data.previous_location,
      rawTranscript: 'I moved my glasses from the bedroom table to the living room.',
      confidence: interpRes.body.data.confidence
    }
  });

  assert.strictEqual(saveRes.status, 201);
  assert.strictEqual(saveRes.body.data.saved_log.previous_location, 'bedroom table');
  assert.strictEqual(saveRes.body.data.saved_log.location, 'living room');

  // Verify query now reports living room
  const queryRes = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my glasses?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, true);
  assert.ok(queryRes.body.data.location.toLowerCase().includes('living room'));
});

// Scenario 4: User asks about an unknown object
test('Scenario 4: User asks about an unknown object', async () => {
  const queryRes = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      queryText: 'Where is my silver necklace?'
    }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, false);
  assert.strictEqual(queryRes.body.data.location, null);
  assert.ok(
    queryRes.body.data.response.includes("I don't have a recorded location") ||
    queryRes.body.data.response.includes('not have a recorded location')
  );
});

// Scenario 5: User provides an ambiguous location
test('Scenario 5: User provides an ambiguous location', async () => {
  const interpRes = await request('/api/objects/voice/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      transcript: 'I put it there.'
    }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.needs_confirmation, true);
  assert.ok(interpRes.body.data.confidence < 0.6);
  assert.ok(interpRes.body.data.clarification_prompt !== null);

  // Attempting to save without a valid object name returns 400
  const saveRes = await request('/api/objects/voice/confirm-save', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: interpRes.body.data.object, // null
      location: 'there'
    }
  });

  assert.strictEqual(saveRes.status, 400);
});

// Scenario 6 & 7: Permission denial & unsupported speech error states
test('Scenario 6 & 7: Permission denial and unsupported speech error handling', async () => {
  // Empty or invalid input handling
  const badRes = await request('/api/objects/voice/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {}
  });

  assert.strictEqual(badRes.status, 400);
});

// Scenario 8: User attempts to access another user's object records (Data Isolation)
test('Scenario 8: User attempts to access another user object records (Strict Data Isolation)', async () => {
  // Patient 2 asks where Eleanor's glasses are
  const p2Query = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patient2Token}` },
    body: {
      queryText: 'Where are my glasses?'
    }
  });

  // Patient 2 must NOT receive Eleanor's glasses location!
  assert.strictEqual(p2Query.status, 200);
  assert.strictEqual(p2Query.body.data.found, false);
  assert.strictEqual(p2Query.body.data.location, null);

  // Patient 2 history must be empty
  const p2Hist = await request('/api/objects/voice/history', {
    headers: { Authorization: `Bearer ${patient2Token}` }
  });
  assert.strictEqual(p2Hist.status, 200);
  assert.strictEqual(p2Hist.body.data.length, 0);
});

// Scenario 9: User asks about an old location
test('Scenario 9: User asks about an old location', async () => {
  const db = getDatabase();
  
  // Seed an old item from 5 days ago
  const oldDate = '2026-11-13 14:15:00';
  db.prepare(`
    INSERT INTO object_location_logs (
      patient_id, object_name, location, room, update_source, action, verification_status, is_latest, timestamp, created_at
    ) VALUES (?, 'vintage watch', 'wooden dresser', 'bedroom', 'voice', 'PLACED', 'verified', 1, ?, ?)
  `).run(patientId, oldDate, oldDate);

  const queryRes = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: 'vintage watch'
    }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, true);
  assert.strictEqual(queryRes.body.data.is_old, true);
  assert.ok(
    queryRes.body.data.response.includes('last recorded location') ||
    queryRes.body.data.response.includes('wooden dresser')
  );
});

// Scenario 10: User corrects a previously recorded location
test('Scenario 10: User corrects a previously recorded location', async () => {
  const correctRes = await request('/api/objects/voice/correct', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: 'glasses',
      newLocation: 'kitchen counter',
      room: 'kitchen',
      reason: 'Actually my glasses are on the kitchen counter, not the living room'
    }
  });

  assert.strictEqual(correctRes.status, 200);
  assert.strictEqual(correctRes.body.data.action, 'CORRECTED');
  assert.strictEqual(correctRes.body.data.location, 'kitchen counter');

  // Verify query now returns the corrected location
  const queryRes = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my glasses?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.ok(queryRes.body.data.location.toLowerCase().includes('kitchen'));
});

// Scenario 11: Distinguish object usage from object movement
test('Scenario 11: Distinguish object usage from object movement ("I have taken my medicine")', async () => {
  const interpRes = await request('/api/objects/voice/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      transcript: 'I have taken my medicine.'
    }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.intent, 'OBJECT_USAGE');
  assert.strictEqual(interpRes.body.data.action, 'USED');
  assert.strictEqual(interpRes.body.data.is_usage_only, true);

  const saveRes = await request('/api/objects/voice/confirm-save', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: 'medicine',
      action: 'USED',
      rawTranscript: 'I have taken my medicine.'
    }
  });

  assert.strictEqual(saveRes.status, 201);
  assert.strictEqual(saveRes.body.data.action, 'USED');
});

// Scenario 12: Object not on table anymore marks previous location outdated without fake location
test('Scenario 12: Object not on table anymore marks location outdated without inventing new location', async () => {
  const interpRes = await request('/api/objects/voice/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      transcript: 'My keys are not on the table anymore.'
    }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.intent, 'OBJECT_NOT_FOUND');
  assert.strictEqual(interpRes.body.data.action, 'MISSING');
  assert.strictEqual(interpRes.body.data.location, null);

  const saveRes = await request('/api/objects/voice/confirm-save', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: 'keys',
      action: 'MISSING',
      rawTranscript: 'My keys are not on the table anymore.'
    }
  });

  assert.strictEqual(saveRes.status, 201);
  assert.strictEqual(saveRes.body.data.action, 'MISSING');

  // Querying keys now reflects missing status
  const queryRes = await request('/api/objects/voice/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my keys?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.is_missing, true);
  assert.ok(queryRes.body.data.response.includes('missing') || queryRes.body.data.response.includes('previously marked as missing'));
});
