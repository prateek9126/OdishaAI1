const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const { getDatabase, initDatabase } = require('../src/config/database');
const { generateToken } = require('../src/utils/jwt');
const CognitiveRecoveryService = require('../src/services/CognitiveRecoveryService');
const { seedRecoveryProgress } = require('../src/seeds/seedRecoveryProgress');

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
  seedRecoveryProgress(db);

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

test.describe('Memory Timeline & Cognitive Recovery Progress System', () => {
  test('CognitiveRecoveryService.getRecoveryOverview calculates recovery score and autonomy metrics', async () => {
    const overview = await CognitiveRecoveryService.getRecoveryOverview(1);
    assert.ok(overview);
    assert.ok(typeof overview.recovery_score === 'number');
    assert.ok(overview.recovery_score >= 0 && overview.recovery_score <= 100);
    assert.ok(overview.autonomy_rate >= 0);
    assert.ok(overview.find_reduction_rate >= 0);
    assert.ok(Array.isArray(overview.daily_breakdown));
    assert.ok(overview.daily_breakdown.length > 0);
    assert.ok(Array.isArray(overview.milestones));
    assert.ok(overview.milestones.length >= 3);
  });

  test('CognitiveRecoveryService detects prompt-to-independence breakthrough (4 days prompted -> Day 5 ate independently)', async () => {
    const overview = await CognitiveRecoveryService.getRecoveryOverview(1);
    assert.ok(overview.routine_autonomy_breakthrough);
    assert.strictEqual(overview.routine_autonomy_breakthrough.independent_day_reached, true);
    assert.ok(overview.routine_autonomy_breakthrough.prompted_days_count >= 2);

    const foodMilestone = overview.milestones.find(m => m.milestone_type === 'autonomy_breakthrough');
    assert.ok(foodMilestone, 'Should contain food autonomy milestone');
    assert.ok(foodMilestone.description.includes('4 prior consecutive days'));
  });

  test('CognitiveRecoveryService verifies spatial memory progress (reduced find queries)', async () => {
    const overview = await CognitiveRecoveryService.getRecoveryOverview(1);
    assert.ok(overview.find_reduction_rate > 0, 'Find reduction rate should be positive indicating progress');

    const findMilestone = overview.milestones.find(m => m.milestone_type === 'spatial_retention');
    assert.ok(findMilestone, 'Should contain spatial retention milestone');
    assert.ok(findMilestone.metrics.reduction_percentage.includes('%'));
  });

  test('GET /api/intelligent-timeline/recovery returns full metrics via HTTP API', async () => {
    const res = await request('/api/intelligent-timeline/recovery', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.ok(res.body.data.recovery_score !== undefined);
    assert.ok(res.body.data.milestones.length >= 3);
    assert.ok(res.body.data.daily_breakdown.length >= 7);
  });

  test('POST /api/intelligent-timeline/recovery/log-autonomy records self-initiated action', async () => {
    const res = await request('/api/intelligent-timeline/recovery/log-autonomy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: {
        actionName: 'Ate dinner without prompt',
        category: 'meal',
        notes: 'Eleanor ate food independently at 7:55 PM before voice chime.'
      }
    });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.success);
    assert.ok(res.body.data.recovery_score);

    // Verify in database that completion was recorded as self_initiated with score 3
    const db = getDatabase();
    const today = new Date().toISOString().split('T')[0];
    const completion = db.prepare(`
      SELECT rc.*, r.title FROM routine_completions rc
      JOIN routines r ON rc.routine_id = r.id
      WHERE r.patient_id = 1 AND rc.completed_date = ? AND rc.completion_type = 'self_initiated'
    `).get(today);

    assert.ok(completion, 'Self-initiated completion should exist in SQLite');
    assert.strictEqual(completion.completion_type, 'self_initiated');
    assert.strictEqual(completion.autonomy_score, 3);
  });

  test('GET /api/intelligent-timeline returns memory events correctly', async () => {
    const res = await request('/api/intelligent-timeline?view=all', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.ok(Array.isArray(res.body.data.events));
  });
});
