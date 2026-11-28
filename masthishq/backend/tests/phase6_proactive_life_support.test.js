const test = require('node:test');
const assert = require('node:assert');
const app = require('../src/app');
const Notification = require('../src/models/Notification');
const ProactiveAssistanceService = require('../src/services/ProactiveAssistanceService');
const PersonalizedLearningService = require('../src/services/PersonalizedLearningService');

let server;
let baseUrl;
let patientToken;
let caregiverToken;
let patientUserId;
let patientId;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  // Login Eleanor Vance (Patient)
  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  patientToken = pLogin.body.data.token;
  patientUserId = pLogin.body.data.user.id;
  patientId = pLogin.body.data.patient_profile ? pLogin.body.data.patient_profile.id : 1;

  // Login Sarah Jenkins (Caregiver)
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

    const req = require('node:http').request(url, reqOptions, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let body;
        try {
          body = JSON.parse(data);
        } catch (e) {
          body = data;
        }
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(JSON.stringify(options.body));
    }
    req.end();
  });
}

test('Phase 6: Daily Routine Engine — CRUD and date-specific completion toggle', async () => {
  // 1. Create a new test routine
  const createRes = await request('/routines', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      title: 'Afternoon Hydration & Porch Rest',
      category: 'activity',
      routine_time: '14:30',
      description: 'Drink a glass of water and sit on the porch swing.'
    }
  });

  assert.strictEqual(createRes.status, 201);
  assert.strictEqual(createRes.body.success, true);
  const createdRoutine = createRes.body.data;
  assert.strictEqual(createdRoutine.title, 'Afternoon Hydration & Porch Rest');
  assert.strictEqual(createdRoutine.category, 'activity');
  const routineId = createdRoutine.id;

  // 2. Fetch routines for today
  const listRes = await request('/routines', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(listRes.status, 200);
  assert.ok(Array.isArray(listRes.body.data));
  const found = listRes.body.data.find(r => r.id === routineId);
  assert.ok(found, 'Created routine must exist in routines list');
  assert.strictEqual(found.completed, false);

  // 3. Toggle completed for today
  const toggleRes1 = await request(`/routines/${routineId}/toggle-today`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(toggleRes1.status, 200);
  assert.strictEqual(toggleRes1.body.data.completed, true);

  // 4. Toggle back to uncompleted
  const toggleRes2 = await request(`/routines/${routineId}/toggle-today`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(toggleRes2.status, 200);
  assert.strictEqual(toggleRes2.body.data.completed, false);

  // 5. Update routine (e.g. pause routine)
  const updateRes = await request(`/routines/${routineId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: { is_active: 0 }
  });
  assert.strictEqual(updateRes.status, 200);
  assert.strictEqual(updateRes.body.data.is_active, 0);

  // 6. Delete routine
  const delRes = await request(`/routines/${routineId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(delRes.status, 200);
});

test('Phase 6: Smart Reminders — Lifecycle, retrieval, and dismissal', async () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  // 1. Create a smart reminder
  const createRes = await request('/smart-reminders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      title: 'Dentist Checkup with Dr. Collins',
      reminder_date: tomorrowStr,
      reminder_time: '11:00',
      category: 'appointment',
      description: 'Routine checkup at Downtown Dental Care.',
      lead_time_minutes: 60
    }
  });

  assert.strictEqual(createRes.status, 201);
  assert.strictEqual(createRes.body.success, true);
  const reminderId = createRes.body.data.id;

  // 2. Fetch all smart reminders
  const listRes = await request('/smart-reminders', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(listRes.status, 200);
  const found = listRes.body.data.find(r => r.id === reminderId);
  assert.ok(found, 'Created reminder must exist');
  assert.strictEqual(found.status, 'pending');

  // 3. Dismiss reminder
  const dismissRes = await request(`/smart-reminders/${reminderId}/dismiss`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(dismissRes.status, 200);
  assert.strictEqual(dismissRes.body.data.status, 'dismissed');

  // 4. Delete reminder
  const delRes = await request(`/smart-reminders/${reminderId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(delRes.status, 200);
});

test('Phase 6: Proactive Assistance Service — Daily Overview with proactive greeting', async () => {
  const res = await request('/daily-assistance/overview', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  const overview = res.body.data;

  // Verify all required Phase 6 overview fields
  assert.ok(overview.proactive_message, 'Must contain proactive greeting/message');
  assert.ok(overview.orientation, 'Must contain current orientation data');
  assert.ok(Array.isArray(overview.today_routines), 'Must list today routines');
  assert.ok(Array.isArray(overview.smart_reminders), 'Must list smart reminders');
  assert.strictEqual(typeof overview.unread_notifications_count, 'number');

  // Verify orientation structure
  assert.ok(overview.orientation.date);
  assert.ok(overview.orientation.time_of_day);
});

test('Phase 6: Context-Aware Memory Retrieval — Grounded schedule inquiries', async () => {
  // Query "What should I remember about today?"
  const res = await request('/daily-assistance/query', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      query: 'What should I remember about today?'
    }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  const data = res.body.data;

  assert.ok(data.response, 'Response must be non-empty');
  assert.strictEqual(data.grounded, true, 'Response must be strictly grounded');
  assert.ok(data.schedule_context, 'Must attach schedule_context');
  assert.ok(Array.isArray(data.schedule_context.routines));
  assert.strictEqual(data.model, 'Masthishq Proactive Context Engine');
});

test('Phase 6: Notification System — Deduplication prevention & read lifecycle', async () => {
  // 1. Check duplicate check logic on model
  const isDup = Notification.existsDuplicate(patientId, 'NonExistentTitleXYZ', 'system', 1);
  assert.strictEqual(isDup, false);

  // 2. Fetch patient notifications
  const listRes = await request('/notifications', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(listRes.status, 200);
  assert.ok(Array.isArray(listRes.body.data));

  if (listRes.body.data.length > 0) {
    const notifId = listRes.body.data[0].id;

    // Mark as read
    const readRes = await request(`/notifications/${notifId}/read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert.strictEqual(readRes.status, 200);
    assert.strictEqual(readRes.body.data.is_read, 1);
  }

  // Mark all read
  const readAllRes = await request('/notifications/read-all', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(readAllRes.status, 200);
  assert.strictEqual(readAllRes.body.success, true);
});

test('Phase 6: Personalized Assistance Learning — Patterns & Scaffolding Recommendation', async () => {
  // 1. Get assistance patterns
  const patternsRes = await request('/personalization/assistance-patterns', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(patternsRes.status, 200);
  assert.strictEqual(patternsRes.body.success, true);
  const patterns = patternsRes.body.data;

  assert.ok(typeof patterns.total_interactions === 'number');
  assert.ok(Array.isArray(patterns.category_breakdown));
  assert.ok(patterns.recommended_scaffolding);
  assert.ok(patterns.clinical_disclaimer.includes('Non-clinical'));

  // 2. Update personalization profile preferences
  const updateRes = await request('/personalization/profile', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      preferred_language: 'en',
      assistance_preferences: {
        preferred_level: 2,
        voice_speed: 'normal'
      }
    }
  });

  assert.strictEqual(updateRes.status, 200);
  assert.strictEqual(updateRes.body.success, true);
  assert.strictEqual(updateRes.body.data.preferred_language, 'en');
});

test('Phase 6: Family & Relationship Memory Network — Retrieval with relation context', async () => {
  const netRes = await request('/family-network', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(netRes.status, 200);
  assert.strictEqual(netRes.body.success, true);
  assert.ok(Array.isArray(netRes.body.data));

  // Verify family relations are enriched with memories and relation tags
  const sarah = netRes.body.data.find(p => p.name.includes('Sarah'));
  assert.ok(sarah, 'Sarah Jenkins must exist in family network');
  assert.ok(sarah.relationship, 'Must specify relationship');
  assert.ok(Array.isArray(sarah.related_memories), 'Must link related autobiographical memories');
});

test('Phase 6: Caregiver Collaboration System — Contributions & Audit Trail', async () => {
  // 1. Caregiver contributions
  const contribRes = await request('/caregiver/contributions', {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });

  assert.strictEqual(contribRes.status, 200);
  assert.strictEqual(contribRes.body.success, true);
  assert.ok(Array.isArray(contribRes.body.data));

  // 2. Audit history
  const auditRes = await request('/caregiver/audit-history', {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });

  assert.strictEqual(auditRes.status, 200);
  assert.strictEqual(auditRes.body.success, true);
  assert.ok(Array.isArray(auditRes.body.data));
});

test('Phase 6: Multimodal Memory Journal — Filtering by person and media', async () => {
  // 1. Fetch journal filtered by person
  const personRes = await request('/memory-journal?person=Rahul', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(personRes.status, 200);
  assert.ok(Array.isArray(personRes.body.data));

  // 2. Fetch journal filtered by media
  const mediaRes = await request('/memory-journal?has_media=true', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(mediaRes.status, 200);
  assert.ok(Array.isArray(mediaRes.body.data));
  mediaRes.body.data.forEach(mem => {
    assert.ok(mem.media_url || mem.has_media, 'Every item must have media attached');
  });
});
