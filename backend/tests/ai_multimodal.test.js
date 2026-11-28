const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const app = require('../src/app');
const { getDatabase } = require('../src/config/database');
const { seedDatabase } = require('../database/seed');

function makeRequest(server, options, body = null) {
  return new Promise((resolve, reject) => {
    const port = server.address().port;
    const reqOptions = {
      hostname: '127.0.0.1',
      port,
      path: options.path,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    const req = http.request(reqOptions, (res) => {
      let rawData = '';
      res.on('data', chunk => { rawData += chunk; });
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(rawData);
        } catch (e) {
          parsed = rawData;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: parsed
        });
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

test('AI Multimodal: Health check confirms Phase 3 Multimodal AI API', async () => {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const res = await makeRequest(server, { path: '/api/health' });
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.version >= '3.0.0');
    assert.ok(res.body.service.includes('Masthishq'));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Gemini RAG conversational response strictly grounded in verified memories', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    // 1. Authenticate as Eleanor Vance
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;
    assert.ok(token);

    // 2. Query about familiar person
    const chatRes1 = await makeRequest(server, {
      path: '/api/ai/chat',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      message: 'Who is Sarah Jenkins?'
    });

    assert.strictEqual(chatRes1.status, 200);
    assert.strictEqual(chatRes1.body.success, true);
    assert.strictEqual(chatRes1.body.data.grounded, true);
    assert.ok(chatRes1.body.data.response.includes('Sarah Jenkins') || chatRes1.body.data.response.includes('daughter'));
    assert.ok(chatRes1.body.data.evidence.length > 0);

    // 3. Query about completely unrecorded topic -> Must not invent memories
    const chatRes2 = await makeRequest(server, {
      path: '/api/ai/chat',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      message: 'What is the secret recipe for Martian chocolate cake?'
    });

    assert.strictEqual(chatRes2.status, 200);
    assert.strictEqual(chatRes2.body.data.grounded, false);
    // Verified that it admits lack of verified record
    assert.ok(chatRes2.body.data.response.toLowerCase().includes('not find') || chatRes2.body.data.response.toLowerCase().includes('no verified') || chatRes2.body.data.response.toLowerCase().includes('caregiver'));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Semantic vector memory retrieval (RAG) with source citations', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    const ragRes = await makeRequest(server, {
      path: '/api/ai/rag/search?q=family+dinner+soup',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    assert.strictEqual(ragRes.status, 200);
    assert.ok(ragRes.body.data.results.length > 0);
    const topResult = ragRes.body.data.results[0];
    assert.ok(topResult.score > 0);
    assert.ok(topResult.citation);
    assert.ok(topResult.citation.source_type);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Personal Knowledge Graph connects People, Objects, Events, Places, Dates', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    // Fetch full knowledge graph
    const graphRes = await makeRequest(server, {
      path: '/api/ai/graph',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    assert.strictEqual(graphRes.status, 200);
    const { nodes, edges, stats } = graphRes.body.data;
    assert.ok(nodes.length >= 4);
    assert.ok(edges.length >= 3);
    assert.ok(stats.people_nodes > 0);
    assert.ok(stats.event_nodes > 0);
    assert.ok(stats.object_nodes > 0);

    // Natural Language Query over graph
    const queryRes = await makeRequest(server, {
      path: '/api/ai/graph/query?q=Sarah',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    assert.strictEqual(queryRes.status, 200);
    assert.strictEqual(queryRes.body.data.found, true);
    assert.ok(queryRes.body.data.relationships.length > 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Face Recognition identifies enrolled individuals & blocks unknown faces without forced match', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    // 1. Recognize known enrolled person (Sarah Jenkins feature vector)
    const knownFeatures = 'biometric_features_Sarah Jenkins_Daughter and Primary Caregiver';
    const recRes = await makeRequest(server, {
      path: '/api/ai/face-recognize',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      feature_vector: knownFeatures
    });

    assert.strictEqual(recRes.status, 200);
    assert.strictEqual(recRes.body.data.recognized, true);
    assert.ok(recRes.body.data.confidence >= 70);
    assert.strictEqual(recRes.body.data.person.name, 'Sarah Jenkins');
    assert.ok(recRes.body.data.introduction.includes('Sarah Jenkins'));

    // 2. Unknown Face encounter -> Must NOT force match
    const unknownFeatures = 'completely_random_unknown_stranger_face_vector_1234567890';
    const unknownRes = await makeRequest(server, {
      path: '/api/ai/face-recognize',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      feature_vector: unknownFeatures
    });

    assert.strictEqual(unknownRes.status, 200);
    assert.strictEqual(unknownRes.body.data.recognized, false);
    assert.strictEqual(unknownRes.body.data.message, 'I am not sure who this person is.');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Object Detection updates last-seen location, appends history & distinguishes from current presence', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    // Trigger camera object detection in Bedroom
    const detRes = await makeRequest(server, {
      path: '/api/ai/object-detect',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      location: 'Master Bedroom Nightstand'
    });

    assert.strictEqual(detRes.status, 200);
    assert.ok(detRes.body.data.detections_count > 0);
    assert.ok(detRes.body.data.updated_objects.length > 0);
    assert.ok(detRes.body.data.distinction_note.includes('last-seen'));

    // Verify object history was updated
    const glasses = detRes.body.data.updated_objects.find(o => o.name.toLowerCase().includes('glass'));
    assert.ok(glasses);
    assert.ok(glasses.new_location.includes('Master Bedroom Nightstand'));

    const histRes = await makeRequest(server, {
      path: `/api/objects/${glasses.id}/history`,
      headers: { 'Authorization': `Bearer ${token}` }
    });
    assert.strictEqual(histRes.status, 200);
    assert.ok(histRes.body.data.length >= 2);
    assert.strictEqual(histRes.body.data[0].source_type, 'camera_scanner');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Voice Assistant multilingual support in English, Hindi, and Odia', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    // Voice configs
    const cfgRes = await makeRequest(server, {
      path: '/api/ai/voice-config',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    assert.strictEqual(cfgRes.status, 200);
    const languages = cfgRes.body.data.map(l => l.key);
    assert.ok(languages.includes('en'));
    assert.ok(languages.includes('hi'));
    assert.ok(languages.includes('or'));

    // Voice transcription for Hindi
    const trRes = await makeRequest(server, {
      path: '/api/ai/voice-transcribe',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      language: 'hi'
    });
    assert.strictEqual(trRes.status, 200);
    assert.strictEqual(trRes.body.data.language, 'hi');
    assert.ok(trRes.body.data.transcription);

    // Multilingual chat in Odia
    const chatOdia = await makeRequest(server, {
      path: '/api/ai/chat',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      message: 'ସାରା ଜେନକିନ୍ସ କିଏ?',
      language: 'or'
    });
    assert.strictEqual(chatOdia.status, 200);
    assert.strictEqual(chatOdia.body.data.language, 'or');
    assert.ok(chatOdia.body.data.response);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Contradiction detection alerts patient with exact caregiver review warning without hallucinating', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    // 1. Submit a conflicting memory about Family Sunday Dinner with an alternate date
    await makeRequest(server, {
      path: '/api/memories',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      title: 'Family Sunday Dinner at Lakehouse',
      description: 'Alternate memory of dinner on a different date with contradictory recollection.',
      category: 'Family',
      event_date: '2026-10-18',
      source_type: 'patient_report'
    });

    // 2. Chat query regarding the dinner date
    const chatRes = await makeRequest(server, {
      path: '/api/ai/chat',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      message: 'When was the Family Sunday Dinner at Lakehouse?'
    });

    assert.strictEqual(chatRes.status, 200);
    assert.strictEqual(chatRes.body.data.conflict, true);
    assert.strictEqual(chatRes.body.data.grounded, false);
    assert.strictEqual(
      chatRes.body.data.response,
      'I found different dates in your memories. Your caregiver can help verify the correct information.'
    );
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Knowledge Graph retrieves connected memories, detects duplicates & supports merge', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    // 1. Connected memories by entity name
    const connRes = await makeRequest(server, {
      path: '/api/ai/graph/connected-memories?entity=Sarah',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    assert.strictEqual(connRes.status, 200);
    assert.strictEqual(connRes.body.success, true);
    assert.ok(connRes.body.data.memories.length > 0);
    assert.ok(connRes.body.data.memories.some(m => m.title.includes('Dinner') || m.title.includes('Address')));

    // 2. Add an intentional duplicate person to verify detection
    await makeRequest(server, {
      path: '/api/people',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      name: 'Sarah J.',
      relationship: 'Daughter and Primary Caregiver',
      description: 'Alternate profile for daughter Sarah'
    });

    // Duplicate detection endpoint
    const dupRes = await makeRequest(server, {
      path: '/api/ai/graph/duplicates',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    assert.strictEqual(dupRes.status, 200);
    assert.ok(dupRes.body.data.count > 0);
    assert.ok(dupRes.body.data.duplicates.some(d => d.entity_type === 'Person'));

    // 3. Test Graph Node Merge
    const KnowledgeGraph = require('../src/models/KnowledgeGraph');
    const n1 = KnowledgeGraph.createNode({
      patient_id: 1,
      node_type: 'Place',
      name: 'Lakehouse Porch',
      attributes: { area: 'outdoors' }
    });
    const n2 = KnowledgeGraph.createNode({
      patient_id: 1,
      node_type: 'Place',
      name: 'Lakehouse Porch Area',
      attributes: { area: 'outdoors' }
    });

    const mergeRes = await makeRequest(server, {
      path: '/api/ai/graph/merge',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      primary_node_id: n1.id,
      duplicate_node_id: n2.id
    });

    assert.strictEqual(mergeRes.status, 200);
    assert.strictEqual(mergeRes.body.data.success, true);
    assert.strictEqual(KnowledgeGraph.findNodeById(n2.id), null);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('AI Multimodal: Media upload records provisional visual features while strictly defaulting to unverified', async () => {
  const db = getDatabase();
  seedDatabase(db);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));

  try {
    const loginRes = await makeRequest(server, { path: '/api/auth/login', method: 'POST' }, {
      email: 'eleanor.vance@example.com',
      password: 'DemoPassword123!'
    });
    const token = loginRes.body.data.token;

    const uploadRes = await makeRequest(server, {
      path: '/api/memories/upload',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    }, {
      title: 'Summer Garden Tea Party',
      description: 'Photograph of tea on the back garden patio with roses blooming.',
      category: 'Personal Experiences',
      event_date: '2026-07-14',
      image_data: 'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      people_linked: ['Eleanor Vance', 'Maya Patel']
    });

    assert.strictEqual(uploadRes.status, 201);
    assert.strictEqual(uploadRes.body.data.title, 'Summer Garden Tea Party');
    // STRICT: Must be unverified by default
    assert.strictEqual(uploadRes.body.data.verification_status, 'unverified');
    assert.ok(uploadRes.body.data.ai_extracted_notes);
    assert.strictEqual(uploadRes.body.data.source_type, 'photograph_upload');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
