const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const app = require('../src/app');

let server;
let baseUrl;
let patientAToken, patientAId;
let patientBToken, patientBId;
let caregiverToken, caregiverId;
let caregiverEmail;
let memoryAId, personAId, objectAId, reminderAId;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  const ts = Date.now();

  // Register Patient A
  const resA = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Isolation Patient A',
      email: `patient.a.${ts}@example.com`,
      password: 'SecurePassword123!',
      role: 'patient'
    }
  });
  patientAToken = resA.body.data.token;
  patientAId = resA.body.data.user.id;

  // Register Patient B
  const resB = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Isolation Patient B',
      email: `patient.b.${ts}@example.com`,
      password: 'SecurePassword123!',
      role: 'patient'
    }
  });
  patientBToken = resB.body.data.token;
  patientBId = resB.body.data.user.id;

  // Register Caregiver C
  caregiverEmail = `isolation.cg.${ts}@example.com`;
  const resC = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Isolation Caregiver C',
      email: caregiverEmail,
      password: 'SecurePassword123!',
      role: 'caregiver'
    }
  });
  caregiverToken = resC.body.data.token;
  caregiverId = resC.body.data.user.id;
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

test('Data Isolation: Patient A creates personal memory, contact, object, and reminder', async () => {
  // Memory
  const memRes = await request('/memories', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientAToken}` },
    body: {
      title: 'Confidential Journal A',
      description: 'Private memory entry belonging only to Patient A',
      category: 'Personal Experiences',
      event_date: '2026-06-15'
    }
  });
  assert.strictEqual(memRes.status, 201);
  memoryAId = memRes.body.data.id;

  // Person
  const pRes = await request('/people', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientAToken}` },
    body: {
      name: 'Alice Private Cousin',
      relationship: 'Cousin',
      description: 'Patient As personal cousin'
    }
  });
  assert.strictEqual(pRes.status, 201);
  personAId = pRes.body.data.id;

  // Object
  const objRes = await request('/objects', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientAToken}` },
    body: {
      object_name: 'Patient A Silver Watch',
      description: 'Vintage heirloom watch',
      current_location: 'Bedside Nightstand'
    }
  });
  assert.strictEqual(objRes.status, 201);
  objectAId = objRes.body.data.id;

  // Reminder
  const remRes = await request('/reminders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientAToken}` },
    body: {
      title: 'Confidential Medication A',
      description: 'Take 2 pills at dusk',
      reminder_time: '2026-11-20T19:00:00Z'
    }
  });
  assert.strictEqual(remRes.status, 201);
  reminderAId = remRes.body.data.id;
});

test('Data Isolation: Patient B cannot view, modify, or list Patient A records', async () => {
  // Try to access Patient A memory directly
  const getMem = await request(`/memories/${memoryAId}`, {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(getMem.status, 404, 'Direct access to another patient memory must return 404');

  // List Patient B memories -> Patient A memory must NOT appear
  const listMem = await request('/memories', {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(listMem.status, 200);
  const foundMem = listMem.body.data.find(m => m.id === memoryAId || m.title === 'Confidential Journal A');
  assert.strictEqual(foundMem, undefined, 'Patient B list must not contain Patient A memory');

  // Try to modify Patient A memory
  const updateMem = await request(`/memories/${memoryAId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientBToken}` },
    body: { title: 'Hacked by Patient B' }
  });
  assert.strictEqual(updateMem.status, 404, 'Modifying another patient memory must return 404');

  // Try to delete Patient A memory
  const delMem = await request(`/memories/${memoryAId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(delMem.status, 404, 'Deleting another patient memory must return 404');

  // Try to access Patient A person directly
  const getPerson = await request(`/people/${personAId}`, {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(getPerson.status, 404, 'Direct access to another patient contact must return 404');

  // List Patient B people -> Patient A contact must not appear
  const listPeople = await request('/people', {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(listPeople.status, 200);
  const foundPerson = listPeople.body.data.find(p => p.id === personAId || p.name === 'Alice Private Cousin');
  assert.strictEqual(foundPerson, undefined, 'Patient B contacts list must not contain Patient A contact');

  // Try to access Patient A object directly
  const getObj = await request(`/objects/${objectAId}`, {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(getObj.status, 404, 'Direct access to another patient object must return 404');

  // List Patient B objects -> Patient A object must not appear
  const listObj = await request('/objects', {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(listObj.status, 200);
  const foundObj = listObj.body.data.find(o => o.id === objectAId || o.object_name === 'Patient A Silver Watch');
  assert.strictEqual(foundObj, undefined, 'Patient B objects list must not contain Patient A object');

  // List Patient B reminders -> Patient A reminder must not appear
  const listRem = await request('/reminders', {
    headers: { Authorization: `Bearer ${patientBToken}` }
  });
  assert.strictEqual(listRem.status, 200);
  const foundRem = listRem.body.data.find(r => r.id === reminderAId || r.title === 'Confidential Medication A');
  assert.strictEqual(foundRem, undefined, 'Patient B reminders must not contain Patient A reminder');
});

test('RBAC & Caregiver Permissions: Unauthorized caregiver receives 403 Forbidden', async () => {
  // Caregiver C is not authorized for Patient A
  const patientRes = await request(`/caregiver/patient/${patientAId}`, {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });
  assert.strictEqual(patientRes.status, 403, 'Unauthorized caregiver access to patient profile must be 403 Forbidden');

  const dashRes = await request('/caregiver/dashboard', {
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': String(patientAId)
    }
  });
  assert.strictEqual(dashRes.status, 403, 'Unauthorized caregiver access to dashboard with patient header must be 403 Forbidden');
});

test('RBAC & Caregiver Permissions: Patient A authorizes Caregiver C, access granted', async () => {
  // Patient A authorizes Caregiver C
  const authRes = await request('/settings/caregivers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientAToken}` },
    body: { caregiver_email: caregiverEmail }
  });
  assert.strictEqual(authRes.status, 201);
  assert.strictEqual(authRes.body.data.email, caregiverEmail);
  assert.strictEqual(authRes.body.data.status, 'active');

  // Verify Caregiver C is in Patient A's authorized list
  const listRes = await request('/settings/caregivers', {
    headers: { Authorization: `Bearer ${patientAToken}` }
  });
  assert.strictEqual(listRes.status, 200);
  const entry = listRes.body.data.find(c => c.id === caregiverId);
  assert.ok(entry, 'Caregiver C must be in authorized caregivers list');

  // Caregiver C can now access Patient A details and dashboard
  const patientRes = await request(`/caregiver/patient/${patientAId}`, {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });
  assert.strictEqual(patientRes.status, 200);
  assert.strictEqual(patientRes.body.data.patient.id, patientAId);

  const dashRes = await request('/caregiver/dashboard', {
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': String(patientAId)
    }
  });
  assert.strictEqual(dashRes.status, 200);
  assert.strictEqual(dashRes.body.data.patient.id, patientAId);
});

test('RBAC & Caregiver Permissions: Patient A revokes Caregiver C, access immediately revoked (403)', async () => {
  // Patient A revokes Caregiver C
  const revokeRes = await request(`/settings/caregivers/${caregiverId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientAToken}` }
  });
  assert.strictEqual(revokeRes.status, 200);

  // Caregiver C now receives 403 Forbidden again
  const patientRes = await request(`/caregiver/patient/${patientAId}`, {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });
  assert.strictEqual(patientRes.status, 403, 'Revoked caregiver access must return 403 Forbidden');
});

test('Data Isolation: AI conversational context never accesses other patient data', async () => {
  // Patient B asks about Patient A's watch
  const chatRes = await request('/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientBToken}` },
    body: {
      message: 'Where is my Silver Watch?'
    }
  });
  assert.strictEqual(chatRes.status, 200);
  // Ensure the AI does not leak Bedside Nightstand or Patient A's watch
  const responseText = (chatRes.body.data.response || '').toLowerCase();
  assert.ok(
    !responseText.includes('bedside nightstand'),
    'Patient B AI context must not reveal Patient A object location'
  );
});
