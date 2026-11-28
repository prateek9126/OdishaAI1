const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase, initDatabase } = require('../src/config/database');
const { seedPhase8 } = require('../database/phase8_seed');
const { seedFamilyTree } = require('../database/family_tree_seed');
const { seedFamilyMeetings } = require('../src/seeds/seedFamilyMeetings');
const { generateToken } = require('../src/utils/jwt');
const FamilyTreeService = require('../src/services/FamilyTreeService');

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
  initDatabase(db);
  seedPhase8(db);
  seedFamilyTree(db);
  seedFamilyMeetings(db);

  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;

  patientToken = generateToken({ userId: 1, email: 'eleanor.vance@example.com', role: 'patient' });
  caregiverToken = generateToken({ userId: 2, email: 'sarah.jenkins@example.com', role: 'caregiver' });

  // Secondary patient for data isolation
  let patient2 = db.prepare("SELECT * FROM users WHERE email = 'patient2_meetings@test.com'").get();
  if (!patient2) {
    const res = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Arthur Dent', 'patient2_meetings@test.com', 'hash', 'patient')").run();
    patient2 = { id: res.lastInsertRowid, email: 'patient2_meetings@test.com', role: 'patient' };
  }
  patient2Token = generateToken({ userId: patient2.id, email: patient2.email, role: 'patient' });
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Family Meetings: Retrieve meetings partitioned into upcoming and past', async () => {
  const res = await request('/api/family-meetings', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.data.upcoming, 'Must have upcoming array');
  assert.ok(res.body.data.past, 'Must have past array');
  assert.ok(res.body.data.upcoming.length >= 1, 'Should have at least 1 upcoming meeting');
  assert.ok(res.body.data.past.length >= 1, 'Should have at least 1 past meeting');

  // Verify meeting fields and participant details
  const firstUpcoming = res.body.data.upcoming[0];
  assert.ok(firstUpcoming.title);
  assert.ok(firstUpcoming.meeting_date);
  assert.ok(firstUpcoming.meeting_time);
  assert.ok(firstUpcoming.location);
  assert.equal(firstUpcoming.is_upcoming, true);
  assert.ok(Array.isArray(firstUpcoming.participants));
});

test('Family Meetings: Schedule a new family visit with participants', async () => {
  const newMeeting = {
    title: 'Weekend Garden Tea with Sarah & Leo',
    purpose: 'Family Visit & Memory Review',
    meeting_date: '2026-12-05',
    meeting_time: '15:00',
    duration_minutes: 60,
    location: 'Garden Patio & Sunroom',
    status: 'scheduled',
    notes: 'Discuss favorite family holiday recipes and look at photo album.',
    participant_ids: [1, 2]
  };

  const res = await request('/api/family-meetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: newMeeting
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.title, newMeeting.title);
  assert.equal(res.body.data.location, newMeeting.location);
  assert.equal(res.body.data.participants.length, 2);
  assert.ok(res.body.data.participants.some(p => p.name.includes('Sarah')));
  assert.ok(res.body.data.participants.some(p => p.name.includes('Leo')));
});

test('Family Meetings: Reject creation when required fields are missing', async () => {
  const invalidMeeting = {
    title: '', // Missing title
    meeting_date: '2026-12-05',
    meeting_time: '15:00',
    location: 'Sunroom'
  };

  const res = await request('/api/family-meetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: invalidMeeting
  });

  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
});

test('Family Meetings: Filter meetings by participating family member', async () => {
  const res = await request('/api/family-meetings?personId=1', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.data.all));
  assert.ok(res.body.data.all.length >= 1);

  // Every meeting returned must include personId 1 in its participants
  for (const m of res.body.data.all) {
    const hasParticipant = m.participants.some(p => p.person_id === 1);
    assert.ok(hasParticipant, `Meeting ${m.id} should include person 1`);
  }
});

test('Family Meetings: Retrieve single meeting details by ID', async () => {
  const res = await request('/api/family-meetings/1', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.id, 1);
  assert.ok(Array.isArray(res.body.data.participants));
});

test('Family Meetings: Update and reschedule existing meeting', async () => {
  const updateData = {
    title: 'Rescheduled Tea & Memory Review',
    meeting_date: '2026-11-23',
    meeting_time: '16:00',
    status: 'rescheduled',
    notes: 'Rescheduled from Sunday to Monday afternoon'
  };

  const res = await request('/api/family-meetings/1', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: updateData
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.title, updateData.title);
  assert.equal(res.body.data.meeting_date, '2026-11-23');
  assert.equal(res.body.data.meeting_time, '16:00');
  assert.equal(res.body.data.status, 'rescheduled');
});

test('Family Meetings: Delete family meeting record', async () => {
  // First create a temporary meeting to delete
  const tempMeetingRes = await request('/api/family-meetings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      title: 'Temporary Meeting To Delete',
      meeting_date: '2026-12-31',
      meeting_time: '12:00',
      location: 'Conference Room',
      participant_ids: [1]
    }
  });

  assert.equal(tempMeetingRes.status, 201);
  const tempId = tempMeetingRes.body.data.id;

  // Delete it
  const delRes = await request(`/api/family-meetings/${tempId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.success, true);

  // Confirm it returns 404
  const getRes = await request(`/api/family-meetings/${tempId}`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.equal(getRes.status, 404);
});

test('Family Meetings: Multi-tenant Patient Data Isolation', async () => {
  // Patient 2 requests meetings -> should not see Patient 1's meetings
  const res = await request('/api/family-meetings', {
    headers: { Authorization: `Bearer ${patient2Token}` }
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.total, 0, 'Patient 2 should have zero meetings');

  // Patient 2 attempts to delete Patient 1's meeting
  const delRes = await request('/api/family-meetings/1', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patient2Token}` }
  });

  assert.equal(delRes.status, 404, 'Cannot delete other patient meeting');
});

test('Family Tree Service: Member Profile includes meetings and circular avatar', async () => {
  const profile = await FamilyTreeService.getPersonProfile(1, 1);

  assert.ok(profile, 'Profile should exist');
  assert.ok(profile.person.photo_url, 'Should have photo URL or avatar');
  assert.ok(profile.person.photo_url.includes('svg') || profile.person.photo_url.includes('http'));
  assert.ok(Array.isArray(profile.meetings), 'Profile must include meetings list');
  assert.ok(profile.meetings_count >= 1, 'Profile must have meetings count');
});
