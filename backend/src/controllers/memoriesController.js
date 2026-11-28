const Memory = require('../models/Memory');
const EvidenceMemoryService = require('../services/EvidenceMemoryService');
const { successResponse, errorResponse } = require('../utils/response');
const { sanitizeString } = require('../utils/validator');
const { logAudit } = require('../utils/logger');

const VALID_CATEGORIES = [
  'Family',
  'Events',
  'Places',
  'Personal Experiences',
  'Routine',
  'Childhood',
  'Important Events',
  'Friends',
  'Travel'
];

const memoriesController = {
  async getMemories(req, res) {
    try {
      const { category, verification_status, search } = req.query;
      const memories = Memory.findAllByPatientId(req.targetPatientId, {
        category,
        verification_status,
        search
      });

      return successResponse(res, memories);
    } catch (err) {
      console.error('getMemories error:', err);
      return errorResponse(res, 'Failed to retrieve personal memories', 500);
    }
  },

  async searchMemories(req, res) {
    try {
      const keyword = req.query.q || req.query.search || '';
      if (!keyword) {
        return successResponse(res, []);
      }

      const results = Memory.search(req.targetPatientId, keyword);
      return successResponse(res, results);
    } catch (err) {
      console.error('searchMemories error:', err);
      return errorResponse(res, 'Failed to perform memory search', 500);
    }
  },

  async getMemoryById(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const memory = Memory.findById(id, req.targetPatientId);

      if (!memory) {
        return errorResponse(res, 'Memory record not found', 404);
      }

      return successResponse(res, memory);
    } catch (err) {
      console.error('getMemoryById error:', err);
      return errorResponse(res, 'Failed to retrieve memory record', 500);
    }
  },

  async createMemory(req, res) {
    try {
      const { title, description, category, event_date, source_type, source_reference, people_linked } = req.body;

      if (!title || !sanitizeString(title)) {
        return errorResponse(res, 'Memory title is required', 400);
      }

      if (!description || !sanitizeString(description)) {
        return errorResponse(res, 'Memory description is required', 400);
      }

      if (!category || !VALID_CATEGORIES.includes(category)) {
        return errorResponse(res, `Valid category required (${VALID_CATEGORIES.join(', ')})`, 400);
      }

      const newMemory = EvidenceMemoryService.createMemory({
        patientId: req.targetPatientId,
        title: sanitizeString(title),
        description: sanitizeString(description),
        category,
        eventDate: event_date ? sanitizeString(event_date) : null,
        sourceType: source_type ? sanitizeString(source_type) : 'patient_report',
        sourceReference: source_reference ? sanitizeString(source_reference) : null,
        peopleLinked: Array.isArray(people_linked) ? people_linked : [],
        authorRole: req.user.role,
        authorName: req.user.name
      });

      logAudit(req.user.id, 'CREATE_MEMORY', 'memories', newMemory.id);

      return successResponse(res, newMemory, 'Personal memory recorded', 201);
    } catch (err) {
      console.error('createMemory error:', err);
      return errorResponse(res, err.message || 'Failed to record memory', 500);
    }
  },

  async uploadMediaMemory(req, res) {
    try {
      const {
        title,
        description,
        category,
        event_date,
        image_data,
        media_url,
        people_linked,
        objects_linked,
        locations_linked
      } = req.body;

      if (!title || !sanitizeString(title)) {
        return errorResponse(res, 'Memory title is required', 400);
      }

      const FileStorageService = require('../services/FileStorageService');
      let finalMediaUrl = null;
      let cleanBase64 = null;

      // Secure file validation & storage
      // Support image_data (data URI), file_data with mime_type, or media_url
      let rawDataUri = image_data;
      if (!rawDataUri && req.body.file_data) {
        const mime = req.body.mime_type || 'image/jpeg';
        rawDataUri = `data:${mime};base64,${req.body.file_data}`;
      }

      if (rawDataUri) {
        const stored = FileStorageService.saveImage(req.targetPatientId, rawDataUri);
        finalMediaUrl = stored.relativeUrl;
        cleanBase64 = rawDataUri.replace(/^data:[a-zA-Z0-9\/\-.+]+;base64,/, '');
      } else if (media_url && typeof media_url === 'string') {
        finalMediaUrl = sanitizeString(media_url);
      }

      let aiNotes = 'Media uploaded for multimodal memory graph. Visual details pending caregiver confirmation.';

      // Extract preliminary features from media if Gemini is configured
      const GeminiService = require('../services/GeminiService');
      if (GeminiService.isAvailable() && cleanBase64) {
        try {
          const model = GeminiService.client.getGenerativeModel({ model: GeminiService.modelName });
          const prompt = 'Identify visual elements in this family photo (setting, objects, people count). Do not guess names.';
          const aiRes = await model.generateContent([
            prompt,
            { inlineData: { data: cleanBase64, mimeType: 'image/jpeg' } }
          ]);
          aiNotes = aiRes.response.text().trim();
        } catch (e) {
          // Keep default provisional notes
        }
      }

      // STRICT: Status is unverified by default. Never automatically mark as verified.
      const newMemory = EvidenceMemoryService.createMemory({
        patientId: req.targetPatientId,
        title: sanitizeString(title),
        description: description ? sanitizeString(description) : 'Photographic record added.',
        category: category && VALID_CATEGORIES.includes(category) ? category : 'Personal Experiences',
        eventDate: event_date ? sanitizeString(event_date) : null,
        sourceType: 'photograph_upload',
        sourceReference: finalMediaUrl || 'Uploaded photographic media',
        peopleLinked: Array.isArray(people_linked) ? people_linked : [],
        objectsLinked: Array.isArray(objects_linked) ? objects_linked : [],
        locationsLinked: Array.isArray(locations_linked) ? locations_linked : [],
        mediaUrl: finalMediaUrl,
        mediaType: 'photograph',
        aiExtractedNotes: aiNotes,
        authorRole: req.user.role,
        authorName: req.user.name
      });

      // Synchronize into Vector store & Knowledge Graph
      const VectorMemoryService = require('../services/VectorMemoryService');
      const KnowledgeGraphService = require('../services/KnowledgeGraphService');
      VectorMemoryService.indexEntity({
        patientId: req.targetPatientId,
        entityType: 'memory',
        entityId: newMemory.id,
        content: `${newMemory.title}. ${newMemory.description}. Notes: ${aiNotes}`,
        metadata: {
          title: newMemory.title,
          category: newMemory.category,
          verification_status: newMemory.verification_status,
          source: 'photograph_upload'
        }
      }).catch(() => {});

      logAudit(req.user.id, 'UPLOAD_MEDIA_MEMORY', 'memories', newMemory.id);

      return successResponse(res, newMemory, 'Photograph memory uploaded and indexed (unverified)', 201);
    } catch (err) {
      console.error('uploadMediaMemory error:', err);
      return errorResponse(res, err.message || 'Failed to upload media memory', 400);
    }
  },

  async updateMemory(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const updated = EvidenceMemoryService.updateMemory(id, req.targetPatientId, req.body, req.user);

      if (!updated) {
        return errorResponse(res, 'Memory record not found', 404);
      }

      logAudit(req.user.id, 'UPDATE_MEMORY', 'memories', id);

      return successResponse(res, updated, 'Memory record updated');
    } catch (err) {
      console.error('updateMemory error:', err);
      const statusCode = (err.message && err.message.toLowerCase().includes('not found')) ? 404 : 400;
      return errorResponse(res, err.message || 'Failed to update memory', statusCode);
    }
  },

  async deleteMemory(req, res) {
    try {
      const id = parseInt(req.params.id, 10);
      const deleted = Memory.delete(id, req.targetPatientId);

      if (!deleted) {
        return errorResponse(res, 'Memory record not found or already deleted', 404);
      }

      logAudit(req.user.id, 'DELETE_MEMORY', 'memories', id);

      return successResponse(res, null, 'Memory record deleted');
    } catch (err) {
      console.error('deleteMemory error:', err);
      return errorResponse(res, 'Failed to delete memory', 500);
    }
  },

  /**
   * Phase 8: Intelligent Memory Discovery
   */
  async getDiscovery(req, res) {
    try {
      const IntelligentMemoryDiscoveryService = require('../services/IntelligentMemoryDiscoveryService');
      const data = await IntelligentMemoryDiscoveryService.getDiscoveryHub(req.targetPatientId);
      return successResponse(res, data, 'Memory discovery hub retrieved.');
    } catch (err) {
      console.error('getDiscovery error:', err);
      return errorResponse(res, 'Failed to load memory discovery hub', 500);
    }
  },

  /**
   * Phase 8: Detect Memory Conflicts & Contradictions
   */
  async getConflicts(req, res) {
    try {
      const MemoryConflictResolutionService = require('../services/MemoryConflictResolutionService');
      const conflicts = await MemoryConflictResolutionService.detectConflictingEvents(req.targetPatientId);
      return successResponse(res, conflicts, 'Memory conflicts detected.');
    } catch (err) {
      console.error('getConflicts error:', err);
      return errorResponse(res, 'Failed to detect memory conflicts', 500);
    }
  },

  /**
   * Phase 8: Detect Duplicate Memories
   */
  async getDuplicates(req, res) {
    try {
      const MemoryConflictResolutionService = require('../services/MemoryConflictResolutionService');
      const duplicates = await MemoryConflictResolutionService.detectDuplicateMemories(req.targetPatientId);
      return successResponse(res, duplicates, 'Duplicate memories detected.');
    } catch (err) {
      console.error('getDuplicates error:', err);
      return errorResponse(res, 'Failed to detect duplicate memories', 500);
    }
  },

  /**
   * Phase 8: Memory Verification Audit History
   */
  async getAuditHistory(req, res) {
    try {
      const MemoryConflictResolutionService = require('../services/MemoryConflictResolutionService');
      const history = await MemoryConflictResolutionService.getVerificationAuditHistory(req.targetPatientId, parseInt(req.params.id, 10));
      if (!history) {
        return errorResponse(res, 'Memory record not found', 404);
      }
      return successResponse(res, history, 'Memory verification audit history retrieved.');
    } catch (err) {
      console.error('getAuditHistory error:', err);
      return errorResponse(res, 'Failed to load memory audit history', 500);
    }
  },

  /**
   * Phase 8: Resolve Memory Conflict
   */
  async resolveConflict(req, res) {
    try {
      const MemoryConflictResolutionService = require('../services/MemoryConflictResolutionService');
      const conflictId = parseInt(req.params.id, 10);
      const { action = 'verify_primary', notes = '' } = req.body;

      const resolved = await MemoryConflictResolutionService.resolveConflict(req.targetPatientId, conflictId, {
        action,
        resolutionNotes: notes,
        caregiverUser: req.user
      });

      return successResponse(res, resolved, 'Memory conflict resolved successfully.');
    } catch (err) {
      console.error('resolveConflict error:', err);
      return errorResponse(res, err.message || 'Failed to resolve memory conflict', 400);
    }
  }
};

module.exports = memoriesController;
