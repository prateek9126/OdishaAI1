const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase, initDatabase } = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt');
const Routine = require('../src/models/Routine');
const HelperScheduleService = require('../src/services/HelperScheduleService');

let server;
let baseUrl;
let patientToken;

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
  HelperScheduleService.seedFixedTimesIfEmpty(1);

  patientToken = generateToken({ userId: 1, email: 'eleanor.vance@example.com', role: 'patient' });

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

test.describe('Helper Fixed Time & Voice Alert Scheduling System', () => {
  test('HelperScheduleService.parseScheduleIntent parses "8pm is the time for food"', () => {
    const intent = HelperScheduleService.parseScheduleIntent('8pm is the time for food');
    assert.ok(intent);
    assert.strictEqual(intent.action, 'create');
    assert.strictEqual(intent.scheduledTime, '20:00');
    assert.strictEqual(intent.category, 'meal');
    assert.strictEqual(intent.voiceAnnouncement, 'Time for the food');
  });

  test('HelperScheduleService.parseScheduleIntent parses "9pm is the time to take medicine"', () => {
    const intent = HelperScheduleService.parseScheduleIntent('9pm is the time to take medicine');
    assert.ok(intent);
    assert.strictEqual(intent.action, 'create');
    assert.strictEqual(intent.scheduledTime, '21:00');
    assert.strictEqual(intent.category, 'medication');
    assert.strictEqual(intent.voiceAnnouncement, 'Time for medicine');
  });

  test('HelperScheduleService.parseScheduleIntent parses list schedules query', () => {
    const intent = HelperScheduleService.parseScheduleIntent('what is my fixed time schedule?');
    assert.ok(intent);
    assert.strictEqual(intent.action, 'list');
  });

  test('HelperScheduleService.handleConversationalSchedule saves to SQLite and formats spoken response', async () => {
    const result = await HelperScheduleService.handleConversationalSchedule(1, '8pm is the time for food');
    assert.ok(result);
    assert.ok(result.answer.includes('Time for the food'));
    assert.ok(result.answer.includes('8:00 PM'));
    assert.ok(result.routine);
    assert.strictEqual(result.routine.scheduled_time, '20:00');
    assert.strictEqual(result.routine.voice_announcement, 'Time for the food');
    assert.strictEqual(result.routine.is_voice_enabled, 1);
  });

  test('Routine model supports voice_announcement, spoken_language, and is_voice_enabled', () => {
    const created = Routine.create({
      patientId: 1,
      title: 'Afternoon Hydration',
      routineType: 'activity',
      scheduledTime: '15:30',
      voiceAnnouncement: 'Time to drink some water',
      spokenLanguage: 'en',
      isVoiceEnabled: 1
    });

    assert.ok(created.id);
    assert.strictEqual(created.scheduled_time, '15:30');
    assert.strictEqual(created.voice_announcement, 'Time to drink some water');
    assert.strictEqual(created.spoken_language, 'en');
    assert.strictEqual(created.is_voice_enabled, 1);

    const fetched = Routine.findById(created.id);
    assert.ok(fetched);
    assert.strictEqual(fetched.voice_announcement, 'Time to drink some water');
    assert.strictEqual(fetched.is_voice_enabled, 1);
  });

  test('POST /api/ai/chat automatically processes fixed-time speech schedule from conversation', async () => {
    const res = await request('/api/ai/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { message: '9pm is the time to take medicine' }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.ok(res.body.data.response.includes('Time for medicine'));
    assert.ok(res.body.data.response.includes('9:00 PM'));
    assert.strictEqual(res.body.data.model, 'helper_schedule_engine');
    assert.ok(res.body.data.helper_schedule);
    assert.strictEqual(res.body.data.helper_schedule.scheduled_time, '21:00');
    assert.strictEqual(res.body.data.helper_schedule.voice_announcement, 'Time for medicine');
  });

  test('GET /api/routines returns voice_announcement and is_voice_enabled fields', async () => {
    const res = await request('/api/routines', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.ok(Array.isArray(res.body.data));

    const dinner = res.body.data.find(r => r.scheduled_time === '20:00');
    assert.ok(dinner, 'Should contain dinner fixed time at 20:00');
    assert.ok(dinner.voice_announcement);
    assert.strictEqual(dinner.voice_announcement, 'Time for the food');

    const med = res.body.data.find(r => r.scheduled_time === '21:00');
    assert.ok(med, 'Should contain medicine fixed time at 21:00');
    assert.ok(med.voice_announcement);
    assert.strictEqual(med.voice_announcement, 'Time for medicine');
  });

  test('POST /api/routines allows helper to create custom fixed time with spoken announcement', async () => {
    const res = await request('/api/routines', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: {
        title: 'Morning Yoga Stretches',
        routineType: 'activity',
        scheduledTime: '07:30',
        voice_announcement: 'Time for your morning gentle stretches',
        spoken_language: 'en',
        is_voice_enabled: 1
      }
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.success);
    assert.strictEqual(res.body.data.title, 'Morning Yoga Stretches');
    assert.strictEqual(res.body.data.scheduled_time, '07:30');
    assert.strictEqual(res.body.data.voice_announcement, 'Time for your morning gentle stretches');
    assert.strictEqual(res.body.data.is_voice_enabled, 1);
  });
});
