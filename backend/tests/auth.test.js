const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const app = require('../src/app');

let server;
let port;
let baseUrl;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}/api`;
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
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, body: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);

    if (options.body) {
      req.write(JSON.stringify(options.body));
    }
    req.end();
  });
}

test('Auth: Register a new patient account', async () => {
  const email = `test.patient.${Date.now()}@example.com`;
  const res = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Test Patient',
      email,
      password: 'StrongPassword123!',
      role: 'patient',
      emergency_contact: 'Family Member - 555-0100'
    }
  });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.body.data.token, 'Token should be returned');
  assert.strictEqual(res.body.data.user.role, 'patient');
});

test('Auth: Login with valid credentials', async () => {
  const res = await request('/auth/login', {
    method: 'POST',
    body: {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    }
  });

  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.body.data.token);
  assert.strictEqual(res.body.data.user.name, 'Eleanor Vance');
});

test('Auth: Reject login with invalid password', async () => {
  const res = await request('/auth/login', {
    method: 'POST',
    body: {
      email: 'eleanor.vance@example.com',
      password: 'WrongPassword999!'
    }
  });

  assert.strictEqual(res.status, 401);
  assert.strictEqual(res.body.success, false);
});

test('Auth: Reject unauthorized request without token', async () => {
  const res = await request('/auth/me');
  assert.strictEqual(res.status, 401);
  assert.strictEqual(res.body.success, false);
});

test('Auth: Successfully retrieve current user with valid token', async () => {
  const loginRes = await request('/auth/login', {
    method: 'POST',
    body: {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    }
  });

  const token = loginRes.body.data.token;
  const meRes = await request('/auth/me', {
    headers: { Authorization: `Bearer ${token}` }
  });

  assert.strictEqual(meRes.status, 200);
  assert.strictEqual(meRes.body.success, true);
  assert.strictEqual(meRes.body.data.user.email, 'eleanor.vance@example.com');
});
