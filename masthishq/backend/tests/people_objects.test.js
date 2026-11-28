const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const app = require('../src/app');

let server;
let baseUrl;
let patientToken;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  patientToken = pLogin.body.data.token;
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

test('People: List recognized people', async () => {
  const res = await request('/people', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
  assert.ok(res.body.data.length >= 4);
});

test('People: Create new person profile', async () => {
  const res = await request('/people', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      name: 'Clara Oswald',
      relationship: 'Neighbor & Garden Club Partner',
      phone: '+1 (555) 789-0123',
      notes: 'Lives in Apartment 3A across the hall.'
    }
  });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.name, 'Clara Oswald');
});

test('Objects: Create and update tracked object with history', async () => {
  // Create object
  const createRes = await request('/objects', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      object_name: 'Knitting Basket',
      description: 'Woven wicker basket with grey wool and bamboo needles.',
      current_location: 'Sunroom Rocking Chair',
      reminders: 'Check before Tuesday afternoon'
    }
  });

  assert.strictEqual(createRes.status, 201);
  const objId = createRes.body.data.id;

  // Update object location
  const updateRes = await request(`/objects/${objId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      current_location: 'Living Room Side Table'
    }
  });

  assert.strictEqual(updateRes.status, 200);
  assert.strictEqual(updateRes.body.data.current_location, 'Living Room Side Table');

  // Verify history contains entries
  const histRes = await request(`/objects/${objId}/history`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(histRes.status, 200);
  assert.ok(histRes.body.data.length >= 2);
  assert.strictEqual(histRes.body.data[0].location, 'Living Room Side Table');
});

test('Reminders: Toggle reminder status', async () => {
  const listRes = await request('/reminders', {
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(listRes.status, 200);
  const reminder = listRes.body.data[0];

  const updateRes = await request(`/reminders/${reminder.id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      status: reminder.status === 'completed' ? 'pending' : 'completed'
    }
  });

  assert.strictEqual(updateRes.status, 200);
  assert.notStrictEqual(updateRes.body.data.status, reminder.status);
});
