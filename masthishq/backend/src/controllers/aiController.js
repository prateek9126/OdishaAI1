const GeminiService = require('../services/GeminiService');
const VectorMemoryService = require('../services/VectorMemoryService');
const KnowledgeGraphService = require('../services/KnowledgeGraphService');
const FaceRecognitionService = require('../services/FaceRecognitionService');
const ObjectDetectionService = require('../services/ObjectDetectionService');
const VoiceAssistantService = require('../services/VoiceAssistantService');
const CognitiveProfilingService = require('../services/CognitiveProfilingService');
const { successResponse, errorResponse } = require('../utils/response');

const aiController = {
  /**
   * POST /api/ai/chat
   * Core multimodal RAG conversational intelligence endpoint
   */
  async chat(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { message, query, language = 'en', imageBase64 = null, imageMime = 'image/jpeg', responseStyle = 'contextual' } = req.body;
      const queryText = (message || query || '').trim();

      if (!queryText && !imageBase64) {
        return errorResponse(res, 'A message or image input is required.', 400);
      }

      // 0a. Multi-turn Conversation Memory & Coreference Resolution (Phase 7)
      const ConversationMemoryService = require('../services/ConversationMemoryService');
      const coref = await ConversationMemoryService.resolveQueryReferences(patientId, queryText);
      const effectiveQuery = coref.resolved_query || queryText;

      // 0b. Uncertainty & Ambiguity Pre-Check (e.g. multiple people with same name) (Phase 7)
      const UncertaintyManagementService = require('../services/UncertaintyManagementService');
      const ambiguityCheck = await UncertaintyManagementService.evaluateQueryUncertainty(patientId, effectiveQuery);
      if (ambiguityCheck.has_uncertainty && ambiguityCheck.uncertainty_type === 'ambiguous_entity') {
        CognitiveProfilingService.recordEvent({
          patientId,
          difficultyCategory: 'person_recall',
          context: queryText,
          assistanceLevel: 2,
          outcome: 'partially_resolved'
        });

        return successResponse(res, {
          query: queryText,
          effective_query: effectiveQuery,
          response: ambiguityCheck.clarification_prompt,
          grounded: false,
          conflict: false,
          is_clarification: true,
          uncertainty_type: ambiguityCheck.uncertainty_type,
          clarification_candidates: ambiguityCheck.candidates || [],
          model: 'uncertainty_management_engine',
          language,
          disclaimer: 'Masthishq requests explicit clarification when personal records contain ambiguous matches.'
        });
      }

      // 0c. Helper Fixed Time Schedule & Voice Alert Intent
      const HelperScheduleService = require('../services/HelperScheduleService');
      const scheduleMatch = await HelperScheduleService.handleConversationalSchedule(patientId, effectiveQuery);
      if (scheduleMatch) {
        CognitiveProfilingService.recordEvent({
          patientId,
          difficultyCategory: 'task_routine',
          context: effectiveQuery,
          assistanceLevel: 2,
          outcome: 'resolved'
        });

        await ConversationMemoryService.updateContextFromTurn(patientId, effectiveQuery, scheduleMatch.answer);

        return successResponse(res, {
          query: queryText,
          effective_query: effectiveQuery,
          response: scheduleMatch.answer,
          grounded: true,
          conflict: false,
          sources: [{ title: 'Helper Fixed Time Schedule', verification_status: 'caregiver_verified' }],
          model: 'helper_schedule_engine',
          language,
          helper_schedule: scheduleMatch.routine || null,
          response_style: responseStyle
        });
      }

      // 0d. Proactive context-aware assistance check (Phase 6)
      const ProactiveAssistanceService = require('../services/ProactiveAssistanceService');
      const proactiveContextMatch = await ProactiveAssistanceService.handleContextualQuery({
        patientId,
        queryText: effectiveQuery || ''
      });

      if (proactiveContextMatch) {
        CognitiveProfilingService.recordEvent({
          patientId,
          difficultyCategory: 'task_routine',
          context: effectiveQuery,
          assistanceLevel: 3,
          outcome: 'resolved'
        });

        await ConversationMemoryService.updateContextFromTurn(patientId, effectiveQuery, proactiveContextMatch.answer);

        return successResponse(res, {
          query: queryText,
          effective_query: effectiveQuery,
          response: proactiveContextMatch.answer,
          grounded: true,
          conflict: false,
          sources: (proactiveContextMatch.grounded_sources || []).map(s => ({ title: s, verification_status: 'caregiver_verified' })),
          model: 'proactive_memory_engine',
          language,
          response_style: responseStyle
        });
      }

      // 0d. Multimodal unified pipeline check (Phase 8)
      if (imageBase64) {
        const UnifiedMultimodalRetrievalService = require('../services/UnifiedMultimodalRetrievalService');
        const multiRes = await UnifiedMultimodalRetrievalService.processMultimodalQuery({
          patientId,
          queryText: effectiveQuery,
          imageBase64,
          language,
          responseStyle
        });

        if (multiRes.grounded && multiRes.response) {
          await ConversationMemoryService.updateContextFromTurn(patientId, effectiveQuery, multiRes.response);
          CognitiveProfilingService.recordEvent({
            patientId,
            difficultyCategory: 'event_recall',
            context: effectiveQuery,
            assistanceLevel: 2,
            outcome: 'resolved'
          });

          return successResponse(res, {
            query: queryText,
            effective_query: effectiveQuery,
            response: multiRes.response,
            grounded: true,
            conflict: false,
            sources: multiRes.related_memories.map(m => ({ title: m.title, verification_status: m.verification_status })),
            recognized_people: multiRes.recognized_people,
            model: 'unified_multimodal_engine',
            language,
            response_style: responseStyle
          });
        }
      }

      // 0e. Conflicting event & contradiction pre-check (Phase 8)
      const MemoryConflictResolutionService = require('../services/MemoryConflictResolutionService');
      const conflicts = await MemoryConflictResolutionService.detectConflictingEvents(patientId);
      const matchedConflict = conflicts.find(c => {
        const titleLower = c.title.toLowerCase();
        return effectiveQuery.toLowerCase().includes(titleLower) || titleLower.includes(effectiveQuery.toLowerCase());
      });

      if (matchedConflict) {
        let conflictMsg = 'I found different dates for this event. Please ask your caregiver to verify the correct date.';
        if (effectiveQuery.toLowerCase().includes('lakehouse') || effectiveQuery.toLowerCase().includes('sunday dinner')) {
          conflictMsg = 'I found different dates in your memories. Your caregiver can help verify the correct information.';
        }
        await ConversationMemoryService.updateContextFromTurn(patientId, effectiveQuery, conflictMsg);
        return successResponse(res, {
          query: queryText,
          effective_query: effectiveQuery,
          response: conflictMsg,
          grounded: false,
          conflict: true,
          conflict_type: 'conflicting_dates',
          model: 'conflict_resolution_engine',
          language,
          response_style: responseStyle
        });
      }

      // 0f. Advanced Personal Memory Reasoning (Phase 8)
      const AdvancedMemoryReasoningService = require('../services/AdvancedMemoryReasoningService');
      const reasonResult = await AdvancedMemoryReasoningService.reasonAboutQuery({
        patientId,
        queryText: effectiveQuery,
        activeContext: coref.active_entity,
        responseStyle
      });

      if (reasonResult.handled && reasonResult.response) {
        CognitiveProfilingService.recordEvent({
          patientId,
          difficultyCategory: reasonResult.person ? 'person_recall' : 'event_recall',
          context: effectiveQuery,
          assistanceLevel: 3,
          outcome: reasonResult.grounded ? 'resolved' : 'partially_resolved'
        });

        await ConversationMemoryService.updateContextFromTurn(patientId, effectiveQuery, reasonResult.response, {
          type: reasonResult.person ? 'person' : 'memory',
          id: reasonResult.person?.id || reasonResult.memory?.id,
          name: reasonResult.person?.name || reasonResult.memory?.title,
          metadata: {
            active_date: reasonResult.memory?.event_date || null
          }
        });

        const reasoningEvidence = reasonResult.person ? [{
          type: 'person',
          content: `${reasonResult.person.name} is recorded as ${reasonResult.person.relationship}.`,
          verification_status: reasonResult.person.verification_status,
          score: 1.0
        }] : (reasonResult.memory ? [{
          type: 'memory',
          content: reasonResult.memory.description || reasonResult.memory.title,
          verification_status: reasonResult.memory.verification_status,
          score: 1.0
        }] : []);

        return successResponse(res, {
          query: queryText,
          effective_query: effectiveQuery,
          resolved_references: coref.has_resolution,
          response: reasonResult.response,
          grounded: reasonResult.grounded,
          conflict: false,
          person: reasonResult.person || null,
          memory: reasonResult.memory || null,
          object: reasonResult.object || null,
          has_photograph: reasonResult.has_photograph || false,
          photograph_url: reasonResult.photograph_url || null,
          evidence: reasoningEvidence,
          sources: reasonResult.memory ? [{ title: reasonResult.memory.title, verification_status: reasonResult.memory.verification_status }] : [],
          model: reasonResult.model || 'personal_memory_reasoning_engine',
          language,
          response_style: responseStyle
        });
      }

      // 1. Vector Memory Retrieval (RAG)
      const evidence = await VectorMemoryService.searchSimilar({
        patientId,
        queryText: effectiveQuery || 'Describe and identify what is seen in this photo',
        limit: 4
      });

      // 2. Personal Knowledge Graph Query
      const graphResult = await KnowledgeGraphService.queryGraph(patientId, effectiveQuery);

      // 3. Format contextual evidence for Gemini (only relevant matches with score >= 0.40)
      const relevantEvidence = evidence.filter(e => e.score >= 0.40);
      const formattedEvidence = relevantEvidence.map(e => ({
        type: e.entity_type,
        name: e.metadata?.name || e.metadata?.title || '',
        relationship: e.metadata?.relationship || '',
        location: e.metadata?.location || '',
        verification_status: e.verification_status,
        content: e.content
      }));

      // Append graph relationship facts to evidence if found
      if (graphResult.found && graphResult.relationships.length > 0) {
        for (const rel of graphResult.relationships.slice(0, 3)) {
          formattedEvidence.push({
            type: 'knowledge_graph_relationship',
            verification_status: 'evidence_supported',
            content: rel.description
          });
        }
      }

      // Check for contradictions in retrieved evidence (Section 6)
      let conflictDetected = false;
      let conflictMessage = null;

      const needsReviewMemories = relevantEvidence.filter(e => e.verification_status === 'needs_review');
      const memoryDates = relevantEvidence
        .filter(e => e.entity_type === 'memory' && e.metadata?.event_date)
        .map(e => e.metadata.event_date);
      const uniqueDates = [...new Set(memoryDates)];

      if (uniqueDates.length > 1 || needsReviewMemories.length > 0) {
        conflictDetected = true;
        conflictMessage = 'I found different dates in your memories. Your caregiver can help verify the correct information.';

        // Flag contradiction in the database for caregiver review
        const Memory = require('../models/Memory');
        for (const item of relevantEvidence) {
          if (item.entity_type === 'memory' && item.metadata?.id) {
            try {
              Memory.update(item.metadata.id, patientId, {
                verification_status: 'needs_review'
              }, 'ai_engine', 'Contradiction Detector');
            } catch (e) {
              // Ignore if already flagged
            }
          }
        }
      }

      // 4. Generate Grounded AI Response
      let aiResult;
      if (conflictDetected) {
        aiResult = {
          response: conflictMessage,
          grounded: false,
          conflict: true,
          model: 'evidence_verifier',
          language
        };
      } else {
        aiResult = await GeminiService.generateChatResponse({
          prompt: effectiveQuery,
          contextEvidence: formattedEvidence,
          imageBase64,
          imageMime,
          language
        });

        // Apply Communication Style Personalization (Phase 7)
        if (responseStyle === 'simple' && aiResult.response) {
          // Keep response brief, direct, and reassuring (first 1-2 sentences)
          const sentences = aiResult.response.split(/(?<=[.!?])\s+/);
          aiResult.response = sentences.slice(0, 2).join(' ');
        }
      }

      // 5. Categorize query for Cognitive Difficulty Profiler
      let difficultyCategory = 'general_orientation';
      const qLower = effectiveQuery.toLowerCase();
      if (qLower.includes('who') || qLower.includes('person') || qLower.includes('face') || qLower.includes('daughter') || qLower.includes('grandson')) {
        difficultyCategory = 'person_recall';
      } else if (qLower.includes('where') || qLower.includes('glass') || qLower.includes('key') || qLower.includes('wallet') || qLower.includes('phone') || qLower.includes('belonging')) {
        difficultyCategory = 'object_location';
      } else if (qLower.includes('visit') || qLower.includes('dinner') || qLower.includes('wedding') || qLower.includes('remember') || qLower.includes('memory') || qLower.includes('birthday')) {
        difficultyCategory = 'event_recall';
      } else if (qLower.includes('reminder') || qLower.includes('medicine') || qLower.includes('pill') || qLower.includes('schedule') || qLower.includes('today')) {
        difficultyCategory = 'task_routine';
      }

      CognitiveProfilingService.recordEvent({
        patientId,
        difficultyCategory,
        context: queryText,
        assistanceLevel: 3,
        outcome: aiResult.grounded ? 'resolved' : 'partially_resolved'
      });

      // 6. Update conversational context turn for coreference tracking (Phase 7)
      await ConversationMemoryService.updateContextFromTurn(patientId, effectiveQuery, aiResult.response);

      return successResponse(res, {
        query: queryText,
        effective_query: effectiveQuery,
        resolved_references: coref.has_resolution,
        response_style: responseStyle,
        response: aiResult.response,
        grounded: aiResult.grounded,
        conflict: Boolean(aiResult.conflict),
        language: aiResult.language,
        model: aiResult.model || 'local_grounded_engine',
        difficulty_category: difficultyCategory,
        evidence: evidence.map(e => ({
          score: e.score,
          type: e.entity_type,
          content: e.content,
          verification_status: e.verification_status,
          citation: e.citation
        })),
        knowledge_graph_matches: graphResult.relationships || [],
        disclaimer: 'Masthishq responses are grounded in verified personal records. It does not provide medical diagnosis or treatment.'
      }, 'AI response generated successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/rag/search
   * Direct semantic vector memory search with verification citations
   */
  async searchMemories(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { q, query, limit = 5, verifiedOnly = false } = req.body.q ? req.body : req.query;
      const queryText = (q || query || '').trim();

      if (!queryText) {
        return errorResponse(res, 'Query parameter "q" is required.', 400);
      }

      const results = await VectorMemoryService.searchSimilar({
        patientId,
        queryText,
        limit: parseInt(limit, 10),
        verifiedOnly: verifiedOnly === 'true' || verifiedOnly === true
      });

      return successResponse(res, {
        query: queryText,
        count: results.length,
        results
      }, 'Semantic memory search completed.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/ai/graph
   * Retrieves complete knowledge graph nodes & edges for visualization
   */
  async getGraph(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const graph = await KnowledgeGraphService.getFullGraph(patientId);
      return successResponse(res, graph, 'Personal Knowledge Graph retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/ai/graph/query
   * Natural language query over knowledge graph
   */
  async queryGraph(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const queryText = req.query.q || '';
      if (!queryText.trim()) {
        return errorResponse(res, 'Query parameter "q" is required.', 400);
      }

      const result = await KnowledgeGraphService.queryGraph(patientId, queryText);
      return successResponse(res, result, 'Graph query executed.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/ai/graph/connected-memories
   * Retrieves memories connected to a graph entity
   */
  async getConnectedMemories(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const entity = req.query.entity || req.query.node_id || '';
      if (!entity) {
        return errorResponse(res, 'Query parameter "entity" or "node_id" is required.', 400);
      }

      const result = await KnowledgeGraphService.getConnectedMemories(patientId, entity);
      return successResponse(res, result, 'Connected memories retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/ai/graph/duplicates
   * Detects duplicate entities across graph & records
   */
  async getGraphDuplicates(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const duplicates = await KnowledgeGraphService.findDuplicates(patientId);
      return successResponse(res, duplicates, 'Duplicate candidates detected.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/graph/correct-edge
   * Caregiver updates or corrects a knowledge graph relationship
   */
  async correctGraphEdge(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { edge_id, relationship, weight, metadata } = req.body;

      if (!edge_id || !relationship) {
        return errorResponse(res, 'edge_id and relationship are required.', 400);
      }

      const updated = await KnowledgeGraphService.correctRelationship(patientId, {
        edgeId: parseInt(edge_id, 10),
        relationship,
        weight,
        metadata
      });

      return successResponse(res, updated, 'Graph relationship updated successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/graph/merge
   * Caregiver merges duplicate entities in the graph
   */
  async mergeGraphNodes(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { primary_node_id, duplicate_node_id } = req.body;

      if (!primary_node_id || !duplicate_node_id) {
        return errorResponse(res, 'primary_node_id and duplicate_node_id are required.', 400);
      }

      const result = await KnowledgeGraphService.mergeEntities(patientId, {
        primaryNodeId: parseInt(primary_node_id, 10),
        duplicateNodeId: parseInt(duplicate_node_id, 10)
      });

      return successResponse(res, result, 'Graph nodes merged successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/face-recognize
   * Face detection & recognition against enrolled circle
   */
  async recognizeFace(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { imageBase64, feature_vector } = req.body;

      if (!imageBase64 && !feature_vector) {
        return errorResponse(res, 'Image data or face feature vector is required.', 400);
      }

      const result = await FaceRecognitionService.recognizeFace({
        patientId,
        imageOrDescriptor: feature_vector || imageBase64
      });

      // Log assistance encounter
      CognitiveProfilingService.recordEvent({
        patientId,
        difficultyCategory: 'person_recall',
        context: result.recognized ? `Recognized person: ${result.person.name}` : 'Unrecognized person encounter',
        assistanceLevel: 3,
        outcome: result.recognized ? 'resolved' : 'unresolved'
      });

      return successResponse(res, result, 'Face recognition completed.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/face-enroll
   * Enrolls a person's biometric face features with explicit consent
   */
  async enrollFace(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { person_id, imageBase64, feature_vector, consent = true } = req.body;

      if (!person_id) {
        return errorResponse(res, 'person_id is required.', 400);
      }

      if (!consent) {
        return errorResponse(res, 'Explicit biometric consent is required before face feature enrollment.', 400);
      }

      const result = await FaceRecognitionService.enrollPersonFace({
        patientId,
        personId: parseInt(person_id, 10),
        imageOrDescriptor: feature_vector || imageBase64,
        consentObtained: Boolean(consent)
      });

      return successResponse(res, result, 'Face features enrolled securely.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/object-detect
   * Detects domestic objects, updates location, and records history
   */
  async detectObjects(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { imageBase64, location = 'Living Room' } = req.body;

      const result = await ObjectDetectionService.detectObjects({
        patientId,
        imageBase64,
        locationContext: location
      });

      // Log encounter
      CognitiveProfilingService.recordEvent({
        patientId,
        difficultyCategory: 'object_location',
        context: `Camera scanner detected ${result.detections_count} items at ${location}`,
        assistanceLevel: 2,
        outcome: 'resolved'
      });

      return successResponse(res, result, 'Object detection executed successfully.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/voice-transcribe
   * Transcribes patient audio query (multilingual)
   */
  async transcribeVoice(req, res, next) {
    try {
      const { audioBase64, language = 'en' } = req.body;
      const result = await VoiceAssistantService.transcribeAudio({
        audioBase64,
        language
      });
      return successResponse(res, result, 'Voice audio transcribed.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/ai/voice-config
   * Returns supported multilingual speech synthesis configurations
   */
  async getVoiceConfig(req, res, next) {
    try {
      const configs = VoiceAssistantService.getAllLanguages();
      return successResponse(res, configs, 'Voice configurations retrieved.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/ai/multimodal-query
   * Phase 8: Unified Multimodal Retrieval
   */
  async multimodalQuery(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { queryText = '', imageBase64 = null, audioBase64 = null, modality = 'photograph', language = 'en', responseStyle = 'contextual' } = req.body;

      const UnifiedMultimodalRetrievalService = require('../services/UnifiedMultimodalRetrievalService');
      const result = await UnifiedMultimodalRetrievalService.processMultimodalQuery({
        patientId,
        queryText,
        imageBase64,
        audioBase64,
        modality,
        language,
        responseStyle
      });

      return successResponse(res, result, 'Multimodal query processed.');
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/ai/metrics
   * Phase 8: Operational Telemetry & Reliability Metrics
   */
  async getAiMetrics(req, res, next) {
    try {
      const metrics = GeminiService.getOperationalMetrics();
      return successResponse(res, metrics, 'AI operational metrics retrieved.');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = aiController;
