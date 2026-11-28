const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');
const { seedPhase8 } = require('../database/phase8_seed');
const { seedFamilyTree } = require('../database/family_tree_seed');
const { generateToken } = require('../src/utils/jwt');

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
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

test.before(async () => {
  const db = getDatabase();
  seedPhase8(db);
  seedFamilyTree(db);

  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;

  patientToken = generateToken({ userId: 1, email: 'eleanor.vance@example.com', role: 'patient' });
  caregiverToken = generateToken({ userId: 2, email: 'sarah.jenkins@example.com', role: 'caregiver' });

  // Secondary patient for data isolation
  let patient2 = db.prepare("SELECT * FROM users WHERE email = 'patient2_tree@test.com'").get();
  if (!patient2) {
    const res = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Arthur Dent', 'patient2_tree@test.com', 'hash', 'patient')").run();
    patient2 = { id: res.lastInsertRowid, email: 'patient2_tree@test.com', role: 'patient' };
  }
  patient2Token = generateToken({ userId: patient2.id, email: patient2.email, role: 'patient' });
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Family Memory Tree: Complete tree loads from database with members, generations, and relationships', async () => {
  const res = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  const data = res.body.data;
  assert.ok(data.total_family_members >= 5);
  assert.strictEqual(data.patient.id, 1);
  assert.ok(data.generations['-1']); // Parents
  assert.ok(data.generations['0']);  // Self / Spouse / Siblings
  assert.ok(data.generations['1']);  // Children
  assert.ok(data.generations['2']);  // Grandchildren
  assert.ok(Array.isArray(data.relationships));
  assert.ok(data.relationships.length > 0);
});

test('Family Memory Tree: Individual member profile returns accurate database memory counts and status', async () => {
  // Find Sarah Jenkins
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const sarah = treeRes.body.data.members.find(m => m.name === 'Sarah Jenkins');
  assert.ok(sarah);

  const profileRes = await request(`/api/family-tree/${sarah.id}`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(profileRes.status, 200);
  const data = profileRes.body.data;
  assert.strictEqual(data.person.id, sarah.id);
  assert.strictEqual(data.person.name, 'Sarah Jenkins');
  assert.strictEqual(data.person.generation, 1);
  assert.ok(data.stats.total > 0);
  assert.ok(data.stats.verified > 0);
  assert.ok(Array.isArray(data.relationships));
});

test('Family Memory Tree: Chronological memories retrieval for a member', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const sarah = treeRes.body.data.members.find(m => m.name === 'Sarah Jenkins');

  const memsRes = await request(`/api/family-tree/${sarah.id}/memories`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(memsRes.status, 200);
  assert.ok(Array.isArray(memsRes.body.data));
  assert.ok(memsRes.body.data.length > 0);

  // Check memory details
  const firstMem = memsRes.body.data[0];
  assert.ok(firstMem.title);
  assert.ok(firstMem.description);
  assert.ok(firstMem.verification_status);
});

test('Family Memory Tree: Photograph gallery retrieves verified photos associated with member', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const leo = treeRes.body.data.members.find(m => m.name.includes('Leo'));
  assert.ok(leo);

  const photosRes = await request(`/api/family-tree/${leo.id}/photos`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(photosRes.status, 200);
  assert.ok(Array.isArray(photosRes.body.data));
  assert.ok(photosRes.body.data.length > 0);
  assert.ok(photosRes.body.data[0].media_url);
});

test('Family Memory Tree: Shared events and occasions retrieval', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const leo = treeRes.body.data.members.find(m => m.name.includes('Leo'));

  const eventsRes = await request(`/api/family-tree/${leo.id}/events`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(eventsRes.status, 200);
  assert.ok(Array.isArray(eventsRes.body.data));
});

test('Family Memory Tree: Relational connections between family members', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const sarah = treeRes.body.data.members.find(m => m.name === 'Sarah Jenkins');

  const connRes = await request(`/api/family-tree/${sarah.id}/connections`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(connRes.status, 200);
  assert.ok(Array.isArray(connRes.body.data.family_links));
  assert.ok(connRes.body.data.family_links.length > 0);
});

test('Family Memory Tree: Natural language search returns grounded answer with evidence citation', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const rahul = treeRes.body.data.members.find(m => m.name === 'Rahul');
  assert.ok(rahul);

  const searchRes = await request(`/api/family-tree/${rahul.id}/search`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      queryText: 'When did Rahul visit for tea?'
    }
  });

  assert.strictEqual(searchRes.status, 200);
  assert.strictEqual(searchRes.body.data.grounded, true);
  assert.ok(searchRes.body.data.response.includes('12 November') || searchRes.body.data.response.includes('2026-11-12') || searchRes.body.data.response.includes('Rahul'));
  assert.ok(searchRes.body.data.evidence.length > 0);
});

test('Family Memory Tree: Refusal fallback when unrecorded query is asked about family member', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const rahul = treeRes.body.data.members.find(m => m.name === 'Rahul');

  const searchRes = await request(`/api/family-tree/${rahul.id}/search`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      queryText: 'Did we go skiing in the Swiss Alps with Rahul in 1999?'
    }
  });

  assert.strictEqual(searchRes.status, 200);
  assert.strictEqual(searchRes.body.data.grounded, false);
  assert.strictEqual(
    searchRes.body.data.response,
    'I could not find enough verified memories about this event.'
  );
});

test('Family Memory Tree: Caregiver can add a new family member', async () => {
  const addRes = await request('/api/family-tree/members', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      name: 'Miriam Vance',
      relationship: 'Sister-in-law',
      generation: 0,
      birth_date: '1954-11-20',
      notes: 'Oliver\'s wife living in Seattle.'
    }
  });

  assert.strictEqual(addRes.status, 201);
  assert.strictEqual(addRes.body.data.name, 'Miriam Vance');
  assert.strictEqual(addRes.body.data.relationship, 'Sister-in-law');
  assert.strictEqual(addRes.body.data.generation, 0);

  // Verify in tree
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.ok(treeRes.body.data.members.some(m => m.name === 'Miriam Vance'));
});

test('Family Memory Tree: Caregiver can update a family member', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const miriam = treeRes.body.data.members.find(m => m.name === 'Miriam Vance');
  assert.ok(miriam);

  const updateRes = await request(`/api/family-tree/members/${miriam.id}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      notes: 'Oliver\'s wife living in Seattle. Expert baker.'
    }
  });

  assert.strictEqual(updateRes.status, 200);
  assert.ok(updateRes.body.data.notes.includes('Expert baker'));
});

test('Family Memory Tree: Caregiver can add and delete relationship links', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const oliver = treeRes.body.data.members.find(m => m.name === 'Oliver Vance');
  const miriam = treeRes.body.data.members.find(m => m.name === 'Miriam Vance');
  assert.ok(oliver);
  assert.ok(miriam);

  // 1. Add relationship
  const relRes = await request('/api/family-tree/relationships', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      person_id_a: oliver.id,
      person_id_b: miriam.id,
      relationship_type: 'spouse',
      relation_label: 'Husband of Miriam',
      generation_offset: 0
    }
  });

  assert.strictEqual(relRes.status, 201);
  const relId = relRes.body.data.id;
  assert.ok(relId);

  // 2. Delete relationship
  const delRes = await request(`/api/family-tree/relationships/${relId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    }
  });

  assert.strictEqual(delRes.status, 200);
});

test('Family Memory Tree: Caregiver can add a memory directly associated with family member', async () => {
  const treeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const leo = treeRes.body.data.members.find(m => m.name.includes('Leo'));

  const memRes = await request(`/api/family-tree/${leo.id}/memories`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      title: 'Leo Science Fair Ribbon',
      description: 'Leo won 2nd place ribbon at Lincoln Elementary science fair with his volcano model.',
      category: 'Events',
      event_date: '2026-11-14',
      verification_status: 'caregiver_verified'
    }
  });

  assert.strictEqual(memRes.status, 201);
  assert.strictEqual(memRes.body.data.title, 'Leo Science Fair Ribbon');
});

test('Family Memory Tree: Patient data isolation enforces security bounds', async () => {
  // Patient 2 requests Patient 1's family tree
  const p2TreeRes = await request('/api/family-tree', {
    headers: { Authorization: `Bearer ${patient2Token}` }
  });

  assert.strictEqual(p2TreeRes.status, 200);
  // Patient 2 has empty family tree
  assert.strictEqual(p2TreeRes.body.data.total_family_members, 0);

  // Patient 2 attempts to query Eleanor's family member by ID (id: 1)
  const p2ProfileRes = await request('/api/family-tree/1', {
    headers: { Authorization: `Bearer ${patient2Token}` }
  });

  assert.strictEqual(p2ProfileRes.status, 404);
});
