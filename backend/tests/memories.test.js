const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const app = require('../src/app');

let server;
let baseUrl;
let patientToken;
let caregiverToken;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  // Login patient
  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  patientToken = pLogin.body.data.token;

  // Login caregiver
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

    const req = http.request(url, reqOptions, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

test('Memories: Create new memory defaults to unverified', async () => {
  const uniqueTitle = `Afternoon Tea on Balcony ${Date.now()}`;
  const res = await request('/memories', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      title: uniqueTitle,
      description: 'Had chamomile tea with lemon cookies while watching birds.',
      category: 'Personal Experiences',
      event_date: '2026-11-17',
      source_type: 'patient_report'
    }
  });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.verification_status, 'unverified');
});

test('Memories: Contradiction handling flags conflicting memories as needs_review', async () => {
  // Attempt to submit a conflicting title with contradictory details for the same category
  const res = await request('/memories', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      title: 'Family Sunday Dinner at Lakehouse',
      description: 'Nobody showed up and the house was empty and cold.', // Contradicts verified dinner with Sarah & Leo
      category: 'Family',
      event_date: '2026-11-15',
      source_type: 'patient_report'
    }
  });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.verification_status, 'needs_review');
  assert.ok(res.body.data.correction_history.length > 0);
  assert.ok(res.body.data.correction_history[0].note.includes('Potential contradiction detected'));
});

test('Memories: Search memories by keyword', async () => {
  const res = await request('/memories/search?q=Lakehouse', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
  assert.ok(res.body.data.length >= 1);
});

test('Memories: Patient cannot mark memory as caregiver_verified', async () => {
  const listRes = await request('/memories', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const unverified = listRes.body.data.find(m => m.verification_status === 'unverified');

  if (unverified) {
    const res = await request(`/memories/${unverified.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { verification_status: 'caregiver_verified' }
    });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('Only authorized caregivers'));
  }
});

test('Memories: Caregiver can verify memory and preserve correction history', async () => {
  const listRes = await request('/memories', {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });
  const target = listRes.body.data.find(m => m.verification_status === 'unverified' || m.verification_status === 'needs_review');

  if (target) {
    const res = await request(`/memories/${target.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: {
        verification_status: 'caregiver_verified',
        source_reference: 'Verified in person by Sarah Jenkins'
      }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.verification_status, 'caregiver_verified');
    assert.ok(res.body.data.correction_history.length > 0);
  }
});
