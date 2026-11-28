const test = require('node:test');
const assert = require('node:assert');
const app = require('../src/app');
const VectorMemoryService = require('../src/services/VectorMemoryService');
const AdaptiveAssistanceService = require('../src/services/AdaptiveAssistanceService');

let server;
let baseUrl;
let patientToken;
let caregiverToken;
let patientUserId;

test.before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  // Login Eleanor (Patient)
  const pLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'eleanor.vance@example.com', password: 'DemoPassword123!' }
  });
  patientToken = pLogin.body.data.token;
  patientUserId = pLogin.body.data.user.id;

  // Login Sarah (Caregiver)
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

test('Phase 5: VectorMemoryService multilingual cross-lingual expansion supports Hindi and Odia', async () => {
  // Hindi expansion
  const hindiExpanded = VectorMemoryService.expandMultilingualQuery('राहुल कौन है?');
  assert.ok(hindiExpanded.length > 0, 'Hindi query should produce tokens');
  assert.ok(hindiExpanded.includes('rahul'), 'Hindi query should expand to include English token "rahul"');

  // Odia expansion
  const odiaExpanded = VectorMemoryService.expandMultilingualQuery('ଚଷମା କେଉଁଠି ଅଛି?');
  assert.ok(odiaExpanded.length > 0, 'Odia query should produce tokens');
  assert.ok(odiaExpanded.includes('glasses'), 'Odia query for glasses should expand to include "glasses"');

  // Multilingual cross-lingual search across patient memories
  const hindiResults = await VectorMemoryService.searchSimilar({
    patientId: patientUserId,
    queryText: 'राहुल कौन है?'
  });
  assert.ok(Array.isArray(hindiResults), 'Should return array of search results');

  const odiaResults = await VectorMemoryService.searchSimilar({
    patientId: patientUserId,
    queryText: 'ଚଷମା କେଉଁଠି ଅଛି?'
  });
  assert.ok(Array.isArray(odiaResults), 'Should return array of search results');
});

test('Phase 5: Extended collection categories support creation & filtering', async () => {
  // Create memory in "Personal Experiences" category
  const resExp = await request('/memories', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${patientToken}` },
    body: {
      title: 'Elementary School Spelling Bee in Cuttack',
      description: 'Won the first place ribbon in 5th grade spelling competition.',
      category: 'Personal Experiences',
      event_date: '1962-03-15',
      source_type: 'personal_note',
      verification_status: 'unverified'
    }
  });

  assert.strictEqual(resExp.status, 201, 'Should create Personal Experiences memory');
  assert.strictEqual(resExp.body.data.category, 'Personal Experiences');
  const memoryId = resExp.body.data.id;

  // Filter memories by category "Personal Experiences"
  const filterRes = await request('/memories?category=Personal%20Experiences', {
    headers: { 'Authorization': `Bearer ${patientToken}` }
  });
  assert.strictEqual(filterRes.status, 200);
  assert.ok(filterRes.body.data.some(m => m.id === memoryId));

  // Create memory in "Events"
  const resEvents = await request('/memories', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${patientToken}` },
    body: {
      title: 'Silver Jubilee Family Reunion',
      description: 'Gathered on the veranda with grandchildren and relatives.',
      category: 'Events',
      event_date: '2020-11-20',
      source_type: 'personal_note',
      verification_status: 'unverified'
    }
  });
  assert.strictEqual(resEvents.status, 201);
  assert.strictEqual(resEvents.body.data.category, 'Events');
});

test('Phase 5: Caregiver audit, memory correction and verification sealing', async () => {
  // Create an unverified memory with an error
  const draftRes = await request('/memories', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${patientToken}` },
    body: {
      title: 'Tea gathering on veranda',
      description: 'Had tea with nephew Rohan.',
      category: 'Personal Experiences',
      source_type: 'voice_note',
      verification_status: 'unverified'
    }
  });
  assert.strictEqual(draftRes.status, 201);
  const memId = draftRes.body.data.id;

  // Caregiver inspects and corrects the memory (corrects nephew Rohan to daughter Sarah)
  const updateRes = await request(`/memories/${memId}`, {
    method: 'PUT',
    headers: { 'Authorization': `Bearer ${caregiverToken}` },
    body: {
      title: 'Tea gathering on veranda with Sarah',
      description: 'Had cardamom tea with daughter Sarah on the front veranda.',
      category: 'Family',
      verification_status: 'caregiver_verified',
      source_reference: 'Verified by primary caregiver Sarah Jenkins via family photo and calendar log.'
    }
  });

  assert.strictEqual(updateRes.status, 200, 'Caregiver should successfully update memory');
  assert.strictEqual(updateRes.body.data.verification_status, 'caregiver_verified');
  assert.strictEqual(updateRes.body.data.title, 'Tea gathering on veranda with Sarah');
  assert.strictEqual(updateRes.body.data.category, 'Family');
  assert.ok(updateRes.body.data.source_reference.includes('Sarah Jenkins'));
});

test('Phase 5: Adaptive Assistance localized 3-Tier progressive hints in Hindi and Odia', async () => {
  // Hindi query triggers Devanagari hints across progressive levels
  const hindiLevel1 = await AdaptiveAssistanceService.processQuery({
    patientId: patientUserId,
    queryText: 'सारा कौन है?',
    requestedLevel: 1
  });
  assert.ok(hindiLevel1.response.includes('परिचित'));

  const hindiLevel2 = await AdaptiveAssistanceService.processQuery({
    patientId: patientUserId,
    queryText: 'सारा कौन है?',
    requestedLevel: 2
  });
  assert.ok(hindiLevel2.response.includes('परिवार'));

  const hindiLevel3 = await AdaptiveAssistanceService.processQuery({
    patientId: patientUserId,
    queryText: 'सारा कौन है?',
    requestedLevel: 3
  });
  assert.ok(hindiLevel3.response.includes('Sarah'));

  // Odia query triggers Odia script hints across progressive levels
  const odiaLevel1 = await AdaptiveAssistanceService.processQuery({
    patientId: patientUserId,
    queryText: 'ସାରା କିଏ?',
    requestedLevel: 1
  });
  assert.ok(odiaLevel1.response.includes('ପରିଚିତ'));

  const odiaLevel2 = await AdaptiveAssistanceService.processQuery({
    patientId: patientUserId,
    queryText: 'ସାରା କିଏ?',
    requestedLevel: 2
  });
  assert.ok(odiaLevel2.response.includes('ପରିବାର'));

  const odiaLevel3 = await AdaptiveAssistanceService.processQuery({
    patientId: patientUserId,
    queryText: 'ସାରା କିଏ?',
    requestedLevel: 3
  });
  assert.ok(odiaLevel3.response.includes('Sarah'));
});
