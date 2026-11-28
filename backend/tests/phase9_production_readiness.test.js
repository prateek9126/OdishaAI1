const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');
const { seedPhase8 } = require('../database/phase8_seed');

let server;
let baseUrl;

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

  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Phase 9 Production Readiness: Health check returns v9.0.0, DB status, and system metrics', async () => {
  const res = await request('/api/health');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.version, '9.0.0');
  assert.strictEqual(res.body.status, 'healthy');
  assert.ok(res.body.service.includes('Masthishq'));
  assert.strictEqual(res.body.database.status, 'connected');
  assert.strictEqual(res.body.database.tables, 25);
  assert.ok(res.body.database.records.memories > 0);
  assert.ok(typeof res.body.uptime_seconds === 'number');
  assert.ok(typeof res.body.system.memory_usage_mb === 'number');
});

test('Phase 9 AI Quality: Standard refusal fallback when evidence is unavailable', async () => {
  const patientLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  assert.strictEqual(patientLogin.status, 200);
  const token = patientLogin.body.data.token;

  // Querying for completely unrecorded fictional topic
  const chatRes = await request('/api/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      message: 'What is my secret spaceship from the Andromeda galaxy?'
    }
  });

  assert.strictEqual(chatRes.status, 200);
  assert.strictEqual(chatRes.body.data.grounded, false);
  assert.strictEqual(
    chatRes.body.data.response,
    'I could not find enough verified information to answer that question.'
  );
});

test('Phase 9 AI Quality: Contradiction detection alerts caregiver verification without guessing', async () => {
  const patientLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  assert.strictEqual(patientLogin.status, 200);
  const token = patientLogin.body.data.token;

  // Add a conflicting memory date for Sunday Dinner
  await request('/api/memories', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      title: 'Family Sunday Dinner at Lakehouse',
      description: 'Alternate contradictory date recollected.',
      category: 'Family',
      event_date: '2026-10-18',
      source_type: 'patient_report'
    }
  });

  const conflictRes = await request('/api/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      message: 'When was the Family Sunday Dinner at Lakehouse?'
    }
  });

  assert.strictEqual(conflictRes.status, 200);
  assert.strictEqual(conflictRes.body.data.conflict, true);
  assert.strictEqual(conflictRes.body.data.grounded, false);
  assert.ok(
    conflictRes.body.data.response.includes('caregiver') ||
    conflictRes.body.data.response.includes('different dates')
  );
});

test('Phase 9 AI Quality: Object detection distinguishes historical database placements from current camera feed', async () => {
  const patientLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  assert.strictEqual(patientLogin.status, 200);
  const token = patientLogin.body.data.token;

  const detectRes = await request('/api/ai/object-detect', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      location: 'Master Bedroom Nightstand'
    }
  });

  assert.strictEqual(detectRes.status, 200);
  const data = detectRes.body.data;
  assert.ok(data.distinction_note.includes('last-seen'));
  assert.ok(data.detections_count > 0);
  assert.ok(data.updated_objects.length > 0);
});

test('Phase 9: Complete 13-Step Patient Workflow End-to-End', async () => {
  const timestamp = Date.now();
  const patientEmail = `patient_p9_${timestamp}@masthishq.test`;

  // Step 1: Patient registers
  const regRes = await request('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Arthur Pendelton',
      email: patientEmail,
      password: 'SecurePassword123!',
      role: 'patient'
    }
  });
  assert.strictEqual(regRes.status, 201);

  // Step 2: Patient logs in
  const loginRes = await request('/api/auth/login', {
    method: 'POST',
    body: {
      email: patientEmail,
      password: 'SecurePassword123!'
    }
  });
  assert.strictEqual(loginRes.status, 200);
  const patientToken = loginRes.body.data.token;

  // Step 3: Patient opens dashboard summary
  const dashRes = await request('/api/dashboard/summary', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(dashRes.status, 200);

  // Step 4: Patient views personal memories
  const memListRes = await request('/api/memories', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(memListRes.status, 200);

  // Step 5: Patient uploads a photograph memory (1x1 PNG transparent)
  const sampleBase64Png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const uploadRes = await request('/api/memories/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      title: 'Backyard Garden Roses',
      description: 'Planted new yellow rose bushes by the stone path.',
      imageBase64: sampleBase64Png,
      mimeType: 'image/png',
      category: 'photograph'
    }
  });
  assert.strictEqual(uploadRes.status, 201);
  assert.ok(uploadRes.body.data.id);

  // Step 6 & 7: Patient asks AI assistant & receives grounded memory retrieval
  const chatRes = await request('/api/ai/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      message: 'What did I plant in the backyard garden?'
    }
  });
  assert.strictEqual(chatRes.status, 200);

  // Step 8: Response displays supporting evidence
  assert.ok(chatRes.body.data.response);

  // Step 9: Patient uses voice interaction (query voice config & transcribe audio)
  const voiceConfigRes = await request('/api/ai/voice-config', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(voiceConfigRes.status, 200);
  assert.ok(Array.isArray(voiceConfigRes.body.data));

  const voiceRes = await request('/api/ai/voice-transcribe', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
      language: 'en'
    }
  });
  assert.strictEqual(voiceRes.status, 200);
  assert.ok(voiceRes.body.data.transcription);

  // Step 10: Patient uses camera-based object detection
  const cameraRes = await request('/api/ai/object-detect', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      location: 'Study Desk'
    }
  });
  assert.strictEqual(cameraRes.status, 200);

  // Step 11: Patient receives scheduled reminders
  const remindersRes = await request('/api/reminders', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(remindersRes.status, 200);

  // Step 12: Patient views personal routines
  const routinesRes = await request('/api/routines', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  assert.strictEqual(routinesRes.status, 200);

  // Step 13: Patient manages preferences
  const updatePrefRes = await request('/api/settings', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      preferred_language: 'en',
      high_contrast: true,
      large_font: true
    }
  });
  assert.strictEqual(updatePrefRes.status, 200);
});

test('Phase 9: Complete 10-Step Caregiver Workflow End-to-End', async () => {
  // Step 1 & 2: Caregiver logs in (Sarah Jenkins - authorized caregiver for Eleanor Vance)
  const loginRes = await request('/api/auth/login', {
    method: 'POST',
    body: {
      email: 'sarah.jenkins@example.com',
      password: 'DemoPassword123!'
    }
  });
  assert.strictEqual(loginRes.status, 200);
  const caregiverToken = loginRes.body.data.token;
  const caregiverId = loginRes.body.data.user.id;

  // Step 3: Caregiver accesses authorized patient profile (Patient 1 - Eleanor Vance)
  const patientDetailRes = await request('/api/caregiver/patient/1', {
    headers: { Authorization: `Bearer ${caregiverToken}` }
  });
  assert.strictEqual(patientDetailRes.status, 200);
  assert.strictEqual(patientDetailRes.body.data.patient.id, 1);

  // Step 4: Caregiver adds personal memory for patient
  const addMemoryRes = await request('/api/memories', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      title: 'Dr. Hayes Cardiology Follow-up',
      description: 'Cardiology routine follow up scheduled at Medical Center Room 402.',
      category: 'Events',
      event_date: '2026-11-28',
      importance: 'high',
      verification_status: 'caregiver_verified'
    }
  });
  assert.strictEqual(addMemoryRes.status, 201);
  const createdMemoryId = addMemoryRes.body.data.id;

  // Step 5: Caregiver uploads a photograph memory for patient
  const sampleBase64Png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const uploadRes = await request('/api/memories/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      title: 'Grandson Leo 8th Birthday',
      description: 'Photograph of Leo blowing candles on chocolate cake.',
      imageBase64: sampleBase64Png,
      mimeType: 'image/png',
      category: 'photograph'
    }
  });
  assert.strictEqual(uploadRes.status, 201);

  // Step 6: Caregiver verifies or corrects memories
  const verifyRes = await request(`/api/memories/${createdMemoryId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      verification_status: 'caregiver_verified',
      verification_source: 'caregiver_audit',
      description: 'Cardiology routine follow up scheduled at Medical Center Room 402. Confirmed with Dr. Hayes office.'
    }
  });
  assert.strictEqual(verifyRes.status, 200);
  assert.strictEqual(verifyRes.body.data.verification_status, 'caregiver_verified');

  // Step 7: Caregiver manages people and relationships
  const addPersonRes = await request('/api/people', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      name: 'Dr. Robert Hayes Specialist',
      relationship: 'Primary Neurologist & Cardiologist',
      notes: 'Consultation every 6 months at Maplewood Clinic',
      importance: 'high'
    }
  });
  assert.strictEqual(addPersonRes.status, 201);
  const newPersonId = addPersonRes.body.data.id;

  const peopleListRes = await request('/api/people', {
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    }
  });
  assert.strictEqual(peopleListRes.status, 200);
  assert.ok(peopleListRes.body.data.some(p => p.id === newPersonId));

  // Step 8: Caregiver creates reminders and routines
  const createReminderRes = await request('/api/reminders', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      title: 'Afternoon Hydration',
      reminder_time: '14:30',
      category: 'hydration',
      frequency: 'daily'
    }
  });
  assert.strictEqual(createReminderRes.status, 201);

  const createRoutineRes = await request('/api/routines', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    },
    body: {
      title: 'Gentle Garden Stroll',
      description: 'Walk around the backyard garden for 15 minutes',
      time_of_day: 'afternoon',
      scheduled_time: '15:00',
      importance: 'medium'
    }
  });
  assert.strictEqual(createRoutineRes.status, 201);

  // Step 9: Caregiver reviews assistance patterns
  const insightsRes = await request('/api/caregiver/insights', {
    headers: {
      Authorization: `Bearer ${caregiverToken}`,
      'X-Patient-Id': '1'
    }
  });
  assert.strictEqual(insightsRes.status, 200);

  // Step 10: Caregiver manages permissions
  const permRes = await request('/api/caregiver/permissions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${caregiverToken}` },
    body: {
      patient_id: 1,
      caregiver_id: caregiverId,
      can_edit_memories: 1,
      can_view_audit: 1,
      can_manage_reminders: 1
    }
  });
  assert.strictEqual(permRes.status, 200);
});
