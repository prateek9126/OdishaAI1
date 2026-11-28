const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');

let server;
let baseUrl;
let patientToken, patientId;
let uploadedMemoryId, uploadedFilePath;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  const ts = Date.now();
  const regRes = await request('/auth/register', {
    method: 'POST',
    body: {
      name: 'Security Test Patient',
      email: `security.patient.${ts}@example.com`,
      password: 'SecurePassword123!',
      role: 'patient'
    }
  });
  patientToken = regRes.body.data.token;
  patientId = regRes.body.data.user.id;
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
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: JSON.parse(data)
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: data
          });
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

test('File Security: Rejects non-image MIME types', async () => {
  const fakePdfBuffer = Buffer.from('%PDF-1.4 malicious content');
  const res = await request('/memories/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      file_name: 'exploit.pdf',
      mime_type: 'application/pdf',
      file_data: fakePdfBuffer.toString('base64'),
      title: 'Malicious PDF'
    }
  });

  assert.strictEqual(res.status, 400);
  assert.ok(res.body.message.includes('Only JPEG, PNG, and WebP images are allowed'));
});

test('File Security: Rejects spoofed MIME types with invalid magic bytes', async () => {
  // Claims to be image/jpeg, but binary content is plain text/script
  const fakeJpgBuffer = Buffer.from('<script>alert("hacked")</script>');
  const res = await request('/memories/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      file_name: 'script.jpg',
      mime_type: 'image/jpeg',
      file_data: fakeJpgBuffer.toString('base64'),
      title: 'Spoofed JPEG'
    }
  });

  assert.strictEqual(res.status, 400);
  assert.ok(
    res.body.message.includes('fails image binary signature verification'),
    'Server must reject file with invalid magic bytes'
  );
});

test('File Security: Saves valid JPEG image with safe UUID and records memory', async () => {
  // Valid minimal JPEG binary buffer (SOI: FFD8, APP0 marker: FFE0, JFIF header)
  const validJpeg = Buffer.from([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10,
    0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x01, 0x00, 0x48, 0x00, 0x48,
    0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43,
    0x00, 0xFF, 0xD9
  ]);

  const res = await request('/memories/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${patientToken}` },
    body: {
      file_name: 'garden_party.jpg',
      mime_type: 'image/jpeg',
      file_data: validJpeg.toString('base64'),
      title: 'Summer Garden Party',
      description: 'Family gathering in the rose garden',
      category: 'personal',
      event_date: '2026-07-04'
    }
  });

  assert.strictEqual(res.status, 201);
  assert.ok(res.body.data.id);
  assert.strictEqual(res.body.data.source_type, 'photograph_upload');
  const mediaRef = res.body.data.source_reference || res.body.data.media_url;
  assert.ok(mediaRef && mediaRef.startsWith('/uploads/'));

  uploadedMemoryId = res.body.data.id;
  const relativeFileName = mediaRef.replace('/uploads/', '');
  uploadedFilePath = path.join(__dirname, '..', 'uploads', relativeFileName);

  // Verify file physically exists on server disk
  assert.strictEqual(fs.existsSync(uploadedFilePath), true, 'Uploaded file must exist in uploads directory');
  assert.strictEqual(fs.statSync(uploadedFilePath).size, validJpeg.length, 'File size on disk must match uploaded buffer');
  assert.ok(relativeFileName.startsWith(`patient_${patientId}_`), 'Filename must contain patient id prefix');
});

test('File Security: Memory deletion cascades and physically removes disk file', async () => {
  assert.strictEqual(fs.existsSync(uploadedFilePath), true, 'File should exist prior to deletion');

  const delRes = await request(`/memories/${uploadedMemoryId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${patientToken}` }
  });

  assert.strictEqual(delRes.status, 200);

  // Verify file was deleted from disk
  assert.strictEqual(
    fs.existsSync(uploadedFilePath),
    false,
    'Physical file must be unlinked from disk upon memory deletion'
  );
});

test('Rate Limiter: Authentication rate limiter enforces 429 after threshold', async () => {
  const badLoginUrl = '/auth/login';
  let rateLimited = false;

  // Dedicated auth limiter limit is 20 requests per 15 min.
  // Send 25 consecutive bad logins:
  for (let i = 0; i < 25; i++) {
    const res = await request(badLoginUrl, {
      method: 'POST',
      body: {
        email: 'attacker@example.com',
        password: `WrongPassword${i}!`
      }
    });

    if (res.status === 429) {
      rateLimited = true;
      assert.ok(res.body.message.includes('Too many authentication attempts'));
      break;
    }
  }

  assert.strictEqual(rateLimited, true, 'Auth rate limiter must return 429 after threshold');
});

test('Security & Reliability: Database integrity pragmas and security headers', async () => {
  const db = getDatabase();

  const busyTimeout = db.pragma('busy_timeout', { simple: true });
  assert.strictEqual(Number(busyTimeout), 5000, 'SQLite busy_timeout must be 5000ms');

  const foreignKeys = db.pragma('foreign_keys', { simple: true });
  assert.strictEqual(Number(foreignKeys), 1, 'SQLite foreign_keys pragma must be enabled (1)');

  // Verify security headers on API responses
  const healthRes = await request('/health');
  assert.strictEqual(healthRes.headers['x-content-type-options'], 'nosniff');
});
