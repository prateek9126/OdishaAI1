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

  let patient2 = db.prepare("SELECT * FROM users WHERE email = 'patient_dual_mic@test.com'").get();
  if (!patient2) {
    const res = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Dual Mic Patient 2', 'patient_dual_mic@test.com', 'hash', 'patient')").run();
    patient2 = { id: res.lastInsertRowid, email: 'patient_dual_mic@test.com', role: 'patient' };
  }
  patient2Token = generateToken({ userId: patient2.id, email: patient2.email, role: 'patient' });
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

// TEST 1: Left microphone saves glasses on table -> Right microphone retrieves glasses on table
test('Dual Mic TEST 1: Left microphone stores glasses on table -> Right microphone retrieves glasses on table', async () => {
  // Left Microphone interprets & stores
  const interpRes = await request('/api/voice-memory/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { transcript: 'I have kept my glasses on the table.' }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.object, 'glasses');
  assert.strictEqual(interpRes.body.data.action, 'PLACED');

  const storeRes = await request('/api/voice-memory/store', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: interpRes.body.data.object,
      location: interpRes.body.data.location,
      room: interpRes.body.data.room,
      action: interpRes.body.data.action,
      rawTranscript: 'I have kept my glasses on the table.'
    }
  });

  assert.strictEqual(storeRes.status, 201);
  assert.strictEqual(storeRes.body.data.saved_log.location, 'table');

  // Right Microphone queries
  const queryRes = await request('/api/voice-memory/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my glasses?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, true);
  assert.ok(queryRes.body.data.response.includes('Your glasses were last recorded on the table'));
});

// TEST 2: Left microphone moves glasses to bedroom drawer -> Right microphone retrieves bedroom drawer
test('Dual Mic TEST 2: Left microphone moves glasses to bedroom drawer -> Right microphone retrieves bedroom drawer', async () => {
  const interpRes = await request('/api/voice-memory/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { transcript: 'I moved my glasses to the bedroom drawer.' }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.object, 'glasses');

  const storeRes = await request('/api/voice-memory/store', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      objectName: 'glasses',
      location: 'bedroom drawer',
      room: 'bedroom',
      action: 'MOVED',
      previousLocation: 'table',
      rawTranscript: 'I moved my glasses to the bedroom drawer.'
    }
  });

  assert.strictEqual(storeRes.status, 201);
  assert.strictEqual(storeRes.body.data.saved_log.location, 'bedroom drawer');
  assert.strictEqual(storeRes.body.data.saved_log.previous_location, 'table');

  // Right Microphone queries
  const queryRes = await request('/api/voice-memory/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my glasses?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, true);
  assert.ok(
    queryRes.body.data.response.includes('bedroom drawer') &&
    queryRes.body.data.response.includes('last recorded')
  );
});

// TEST 3: Right microphone queries unrecorded object (e.g. unknown gold watch)
test('Dual Mic TEST 3: Right microphone queries unrecorded object -> explains no location available', async () => {
  const queryRes = await request('/api/voice-memory/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my diamond earrings?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, false);
  assert.strictEqual(queryRes.body.data.location, null);
  assert.ok(
    queryRes.body.data.response.includes("I don't have a recorded location") &&
    queryRes.body.data.response.includes('Remember microphone')
  );
});

// TEST 4: Check that previous location remains in history
test('Dual Mic TEST 4: Previous locations remain in complete history (never overwritten)', async () => {
  const histRes = await request('/api/voice-memory/history?objectName=glasses', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(histRes.status, 200);
  assert.ok(histRes.body.data.length >= 2);
  
  // Verify both 'bedroom drawer' (latest) and 'table' (previous) exist
  const locations = histRes.body.data.map(h => h.location);
  assert.ok(locations.includes('bedroom drawer'));
  assert.ok(locations.includes('table'));
});

// TEST 5: Check that different users cannot access each other records (Patient Isolation)
test('Dual Mic TEST 5: Different users cannot access each others records', async () => {
  // Patient 2 queries Eleanor's glasses
  const queryRes = await request('/api/voice-memory/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patient2Token}` },
    body: { queryText: 'Where are my glasses?' }
  });

  // Patient 2 must NOT find Eleanor's glasses
  assert.strictEqual(queryRes.status, 200);
  assert.strictEqual(queryRes.body.data.found, false);
  assert.strictEqual(queryRes.body.data.location, null);

  // Patient 2 history must be isolated
  const histRes = await request('/api/voice-memory/history', {
    headers: { Authorization: `Bearer ${patient2Token}` }
  });
  assert.strictEqual(histRes.status, 200);
  assert.strictEqual(histRes.body.data.length, 0);
});

// TEST 6: Check input validation and error handling
test('Dual Mic TEST 6: Input validation and rejection of empty/invalid inputs', async () => {
  const badStore = await request('/api/voice-memory/store', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { objectName: '', location: '' }
  });

  assert.strictEqual(badStore.status, 400);

  const badQuery = await request('/api/voice-memory/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {}
  });

  assert.strictEqual(badQuery.status, 400);
});

// TEST 7: Recognition of common household objects like "bottle" (fixing user screenshot case)
test('Dual Mic TEST 7: Syntactic recognition of "Bottle is on the table"', async () => {
  const interpRes = await request('/api/voice-memory/interpret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { transcript: 'Bottle is on the table.' }
  });

  assert.strictEqual(interpRes.status, 200);
  assert.strictEqual(interpRes.body.data.object, 'bottle');
  assert.strictEqual(interpRes.body.data.location, 'table');
  assert.strictEqual(interpRes.body.data.action, 'PLACED');
  assert.ok(interpRes.body.data.confidence >= 0.85);
});

// TEST 8: PUT /api/voice-memory/location/:id updates location and creates history entry
test('Dual Mic TEST 8: PUT /api/voice-memory/location/:id updates object location and records history', async () => {
  const tracked = TrackedObject.findByName(1, 'glasses');
  assert.ok(tracked);

  const putRes = await request(`/api/voice-memory/location/${tracked.id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      newLocation: 'front porch table',
      room: 'porch',
      reason: 'Moved outside for morning tea'
    }
  });

  assert.strictEqual(putRes.status, 200);
  assert.strictEqual(putRes.body.data.location, 'front porch table');

  // Verify query now reports porch table
  const queryRes = await request('/api/voice-memory/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { queryText: 'Where are my glasses?' }
  });

  assert.strictEqual(queryRes.status, 200);
  assert.ok(queryRes.body.data.location.includes('front porch table'));
});
