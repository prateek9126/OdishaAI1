const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const app = require('../src/app');

let server;
let baseUrl;
let patientToken;
let caregiverToken;
let secondCaregiverToken;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  // Login Eleanor
  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  patientToken = pLogin.body.data.token;

  // Login Sarah (Authorized Caregiver)
  const cgLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'sarah.jenkins@example.com', password: 'DemoPassword123!' }
  });
  caregiverToken = cgLogin.body.data.token;

  // Register Second Caregiver (NOT authorized for Eleanor)
  const c2Email = `unauthorized.cg.${Date.now()}@example.com`;
  const c2Reg = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Unlinked Caregiver',
      email: c2Email,
      password: 'StrongPassword123!',
      role: 'caregiver'
    }
  });
  secondCaregiverToken = c2Reg.body.data.token;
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

test('Assistance: Record assistance event & retrieve cognitive difficulty profile', async () => {
  const eventRes = await request('/assistance/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      difficulty_category: 'object_location',
      context: 'Inquired where front door keyring was located.',
      assistance_level: 3,
      outcome: 'resolved'
    }
  });

  assert.strictEqual(eventRes.status, 201);
  assert.strictEqual(eventRes.body.data.difficulty_category, 'object_location');

  const profileRes = await request('/assistance/profile?days=7', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(profileRes.status, 200);
  assert.ok(profileRes.body.data.total_recorded_events >= 1);
  assert.ok(Array.isArray(profileRes.body.data.patterns));
  assert.ok(profileRes.body.data.clinical_disclaimer.includes('not clinical diagnostic scores'));
});

test('Adaptive Assistance: Progressive assistance levels (Level 1, 2, 3)', async () => {
  // Level 1: Subtle orientation hint
  const res1 = await request('/assistance/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { query: 'Who is this person?', level: 1 }
  });
  assert.strictEqual(res1.status, 200);
  assert.strictEqual(res1.body.data.assistance_level, 1);
  assert.ok(res1.body.data.response.includes('familiar'));

  // Level 2: Categorical/relational clue
  const res2 = await request('/assistance/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { query: 'Who is this person?', level: 2 }
  });
  assert.strictEqual(res2.status, 200);
  assert.strictEqual(res2.body.data.assistance_level, 2);
  assert.ok(res2.body.data.response.includes('family') || res2.body.data.response.includes('care team'));

  // Level 3: Specific verified identification
  const res3 = await request('/assistance/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { query: 'Who is this person?', level: 3 }
  });
  assert.strictEqual(res3.status, 200);
  assert.strictEqual(res3.body.data.assistance_level, 3);
  assert.ok(res3.body.data.response.includes('Sarah Jenkins') || res3.body.data.response.includes('daughter'));
});

test('Caregiver: Authorized caregiver can access dashboard', async () => {
  const res = await request('/caregiver/dashboard', {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.patient.name, 'Eleanor Vance');
  assert.ok(Array.isArray(res.body.data.assistance_patterns));
});

test('Caregiver: Unauthorized caregiver is blocked from accessing patient records', async () => {
  // Second caregiver is not linked to Eleanor Vance
  const res = await request('/caregiver/dashboard', {
    headers: {
      Authorization: `Bearer ${secondCaregiverToken}`,
      'X-Patient-Id': '1' // Eleanor's ID
    }
  });

  assert.strictEqual(res.status, 403);
  assert.strictEqual(res.body.success, false);
});
