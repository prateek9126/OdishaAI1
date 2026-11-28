const express = require('express');
const aiController = require('../controllers/aiController');
const { authenticate, resolveTargetPatient } = require('../middleware/auth');

const router = express.Router();

// All AI endpoints require authentication and patient context resolution
router.use(authenticate);
router.use(resolveTargetPatient);

// 1. Gemini Conversational Assistant (Grounded RAG)
router.post('/chat', aiController.chat);

// 2. Multimodal Semantic Vector Search (RAG)
router.get('/rag/search', aiController.searchMemories);
router.post('/rag/search', aiController.searchMemories);

// 3. Personal Knowledge Graph
router.get('/graph', aiController.getGraph);
router.get('/graph/query', aiController.queryGraph);
router.get('/graph/connected-memories', aiController.getConnectedMemories);
router.get('/graph/duplicates', aiController.getGraphDuplicates);
router.post('/graph/correct-edge', aiController.correctGraphEdge);
router.post('/graph/merge', aiController.mergeGraphNodes);

// 4. Computer Vision - Face Recognition & Enrollment
router.post('/face-recognize', aiController.recognizeFace);
router.post('/face-enroll', aiController.enrollFace);

// 5. Computer Vision - Object Recognition & Location Tracking
router.post('/object-detect', aiController.detectObjects);

// 6. Voice Assistant (Multilingual)
router.post('/voice-transcribe', aiController.transcribeVoice);
router.get('/voice-config', aiController.getVoiceConfig);

// 7. Phase 8: Unified Multimodal Query & Operational Telemetry
router.post('/multimodal-query', aiController.multimodalQuery);
router.get('/metrics', aiController.getAiMetrics);

module.exports = router;
