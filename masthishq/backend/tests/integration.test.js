const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const app = require('../src/app');

let server;
let baseUrl;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });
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

test('Integration: Complete Patient & Caregiver End-to-End Workflow', async () => {
  // 1. Patient Login
  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  assert.strictEqual(pLogin.status, 200);
  const patientToken = pLogin.body.data.token;
  const pHeaders = { Authorization: `Bearer ${patientToken}` };

  // 2. Caregiver Login
  const cgLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'sarah.jenkins@example.com', password: 'DemoPassword123!' }
  });
  assert.strictEqual(cgLogin.status, 200);
  const caregiverToken = cgLogin.body.data.token;
  const cgHeaders = { Authorization: `Bearer ${caregiverToken}` };

  // 3. Patient Dashboard Summary
  const summaryRes = await request('/dashboard/summary', { headers: pHeaders });
  assert.strictEqual(summaryRes.status, 200);
  assert.strictEqual(summaryRes.body.data.patient.name, 'Eleanor Vance');
  assert.ok(Array.isArray(summaryRes.body.data.important_memories));

  // 4. Memory Lifecycle: Creation by Patient
  const memoryTitle = `Sunday Lake Walk ${Date.now()}`;
  const memCreateRes = await request('/memories', {
    method: 'POST',
    headers: pHeaders,
    body: {
      title: memoryTitle,
      description: 'Took a gentle 20-minute walk by the lake with Sarah and watched the ducks.',
      category: 'Events',
      event_date: '2026-11-18',
      source_type: 'patient_report'
    }
  });
  assert.strictEqual(memCreateRes.status, 201);
  const memoryId = memCreateRes.body.data.id;
  assert.strictEqual(memCreateRes.body.data.verification_status, 'unverified');

  // 5. Memory Verification: Caregiver verifies record
  const verifyRes = await request(`/memories/${memoryId}`, {
    method: 'PUT',
    headers: cgHeaders,
    body: {
      verification_status: 'caregiver_verified',
      source_reference: 'Sarah confirmed: Walk was taken after lunch'
    }
  });
  assert.strictEqual(verifyRes.status, 200);
  assert.strictEqual(verifyRes.body.data.verification_status, 'caregiver_verified');

  // 6. People Directory: Add Contact
  const personRes = await request('/people', {
    method: 'POST',
    headers: pHeaders,
    body: {
      name: 'Oliver Vance',
      relationship: 'Brother',
      phone: '+1 (555) 901-2345',
      notes: 'Calls every Sunday evening from Seattle'
    }
  });
  assert.strictEqual(personRes.status, 201);
  assert.strictEqual(personRes.body.data.name, 'Oliver Vance');

  // 7. Tracked Objects: Update Location & Audit Trail
  const objListRes = await request('/objects', { headers: pHeaders });
  assert.strictEqual(objListRes.status, 200);
  const firstObj = objListRes.body.data[0];

  const updateLocRes = await request(`/objects/${firstObj.id}`, {
    method: 'PUT',
    headers: pHeaders,
    body: {
      current_location: 'Kitchen Island Next to Fruit Bowl',
      source_type: 'manual_entry'
    }
  });
  assert.strictEqual(updateLocRes.status, 200);
  assert.strictEqual(updateLocRes.body.data.current_location, 'Kitchen Island Next to Fruit Bowl');

  // 8. Adaptive Assistance Query & Cognitive Profiling Event
  const assistRes = await request('/assistance/query', {
    method: 'POST',
    headers: pHeaders,
    body: {
      query: 'Where are my glasses?',
      level: 3
    }
  });
  assert.strictEqual(assistRes.status, 200);
  assert.strictEqual(assistRes.body.data.difficulty_category, 'object_location');
  assert.ok(assistRes.body.data.response.toLowerCase().includes('glasses'));

  // 9. Caregiver Dashboard: Verify Patterns & Observational Log
  const cgDashRes = await request('/caregiver/dashboard', { headers: cgHeaders });
  assert.strictEqual(cgDashRes.status, 200);
  assert.ok(cgDashRes.body.data.assistance_patterns.length > 0);
  assert.ok(cgDashRes.body.data.clinical_disclaimer.includes('No clinical diagnosis'));

  // 10. User Settings Update
  const settingsUpdateRes = await request('/settings', {
    method: 'PUT',
    headers: pHeaders,
    body: {
      emergency_contact: 'Sarah Jenkins (Daughter) - Primary Contact'
    }
  });
  assert.strictEqual(settingsUpdateRes.status, 200);
  assert.strictEqual(settingsUpdateRes.body.data.profile.emergency_contact, 'Sarah Jenkins (Daughter) - Primary Contact');
});
