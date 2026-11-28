const MemoryEmbedding = require('../models/MemoryEmbedding');
const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const Reminder = require('../models/Reminder');
const GeminiService = require('./GeminiService');
const logger = require('../utils/logger');

const MULTILINGUAL_SYNONYMS = new Map([
  ['राहुल', 'rahul'],
  ['ରାହୁଲ', 'rahul'],
  ['सारा', 'sarah'],
  ['ସାରା', 'sarah'],
  ['चश्मा', 'glasses reading glasses'],
  ['ଚଷମା', 'glasses reading glasses'],
  ['चाबी', 'keys keyring'],
  ['ଚାବି', 'keys keyring'],
  ['दवा', 'medication pill donepezil'],
  ['ଔଷଧ', 'medication pill donepezil'],
  ['जन्मदिन', 'birthday celebration'],
  ['ଜନ୍ମଦିନ', 'birthday celebration'],
  ['पोता', 'grandson'],
  ['ନାତି', 'grandson'],
  ['बेटी', 'daughter'],
  ['ଝିଅ', 'daughter'],
  ['घर', 'home house'],
  ['ଘର', 'home house'],
  ['डॉक्टर', 'doctor physician hayes'],
  ['ଡାକ୍ତର', 'doctor physician hayes']
]);

const VectorMemoryService = {
  /**
   * Expands query with multilingual concepts for cross-lingual retrieval
   */
  expandMultilingualQuery(queryText) {
    if (!queryText) return '';
    let expanded = queryText.toLowerCase();
    for (const [nonEng, eng] of MULTILINGUAL_SYNONYMS.entries()) {
      if (queryText.includes(nonEng)) {
        expanded += ` ${eng}`;
      }
    }
    return expanded;
  },

  /**
   * Computes cosine similarity between two float arrays
   */
  cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom > 0 ? (dot / denom) : 0;
  },

  /**
   * Indexes or updates a single entity's vector embedding in SQLite
   */
  async indexEntity({ patientId, entityType, entityId, content, metadata = {} }) {
    try {
      const embedding = await GeminiService.getEmbedding(content);
      // Remove any existing embedding for this entity
      MemoryEmbedding.deleteByEntity(patientId, entityType, entityId);
      return MemoryEmbedding.create({
        patient_id: patientId,
        entity_type: entityType,
        entity_id: entityId,
        content,
        embedding,
        metadata
      });
    } catch (err) {
      logger.warn(`[VectorMemoryService] Failed to index entity ${entityType}#${entityId}: ${err.message}`);
      return null;
    }
  },

  /**
   * Synchronizes all existing patient memories, people, objects, and reminders into vector storage
   */
  async syncPatientEmbeddings(patientId) {
    logger.info(`[VectorMemoryService] Syncing vector embeddings for patient ${patientId}...`);

    // 1. Memories
    const memories = Memory.findAllByPatientId(patientId);
    for (const m of memories) {
      const content = `${m.title}. ${m.description} Category: ${m.category}. Date: ${m.event_date || 'N/A'}. People: ${Array.isArray(m.people_linked) ? m.people_linked.join(', ') : ''}. Source: ${m.source_reference || m.source_type}.`;
      await this.indexEntity({
        patientId,
        entityType: 'memory',
        entityId: m.id,
        content,
        metadata: {
          title: m.title,
          category: m.category,
          event_date: m.event_date,
          verification_status: m.verification_status,
          source: m.source_reference || m.source_type
        }
      });
    }

    // 2. People
    const people = Person.findAllByPatientId(patientId);
    for (const p of people) {
      const content = `${p.name} is ${p.relationship}. ${p.description || ''} Notes: ${p.notes || ''} Last interaction: ${p.last_interaction || 'N/A'}.`;
      await this.indexEntity({
        patientId,
        entityType: 'person',
        entityId: p.id,
        content,
        metadata: {
          name: p.name,
          relationship: p.relationship,
          verification_status: p.verification_status,
          phone: p.phone
        }
      });
    }

    // 3. Tracked Objects
    const objects = TrackedObject.findAllByPatientId(patientId);
    for (const obj of objects) {
      const content = `${obj.object_name}. Last seen location: ${obj.current_location}. Description: ${obj.description || ''}. Routine notes: ${obj.reminders || ''}.`;
      await this.indexEntity({
        patientId,
        entityType: 'object',
        entityId: obj.id,
        content,
        metadata: {
          name: obj.object_name,
          location: obj.current_location,
          last_seen_at: obj.last_seen_at
        }
      });
    }

    // 4. Reminders
    const reminders = Reminder.findAllByPatientId(patientId);
    for (const r of reminders) {
      const content = `Scheduled reminder: ${r.title} at ${r.reminder_time}. Details: ${r.description || ''}. Status: ${r.status}.`;
      await this.indexEntity({
        patientId,
        entityType: 'reminder',
        entityId: r.id,
        content,
        metadata: {
          title: r.title,
          time: r.reminder_time,
          status: r.status
        }
      });
    }

    logger.info(`[VectorMemoryService] Vector embedding sync complete for patient ${patientId}`);
  },

  async findSimilarMemories(patientId, queryText, limit = 5) {
    return this.searchSimilar({ patientId, queryText, limit, entityTypes: ['memory'] });
  },

  /**
   * Performs semantic similarity search with verification filtering and citation scoring
   */
  async searchSimilar({ patientId, queryText, limit = 5, entityTypes = null, verifiedOnly = false }) {
    if (!queryText || !queryText.trim()) return [];

    const effectiveQuery = this.expandMultilingualQuery(queryText);

    let embeddings = MemoryEmbedding.findAllByPatientId(patientId);

    // If no embeddings exist yet, trigger an initial sync
    if (!embeddings || embeddings.length === 0) {
      await this.syncPatientEmbeddings(patientId);
      embeddings = MemoryEmbedding.findAllByPatientId(patientId);
    }

    const queryVec = await GeminiService.getEmbedding(effectiveQuery);

    const scored = [];
    for (const item of embeddings) {
      if (entityTypes && Array.isArray(entityTypes) && !entityTypes.includes(item.entity_type)) {
        continue;
      }

      const meta = item.metadata || {};
      if (verifiedOnly && meta.verification_status && meta.verification_status === 'unverified') {
        continue;
      }

      const STOP_WORDS = new Set([
        'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of', 'or', 'by',
        'what', 'who', 'where', 'when', 'how', 'why', 'this', 'that', 'my', 'your', 'his', 'her',
        'with', 'from', 'as', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
        'do', 'does', 'did', 'but', 'not', 'so', 'can', 'could', 'would', 'should', 'all', 'any'
      ]);

      // Check vector length compatibility
      let score = 0;
      if (item.embedding && item.embedding.length === queryVec.length) {
        score = this.cosineSimilarity(queryVec, item.embedding);
      } else {
        // Fallback lexical token overlap if vector dimensions differ
        const qTokens = new Set(effectiveQuery.toLowerCase().split(/\s+/).filter(t => t.length > 2 && !STOP_WORDS.has(t)));
        const cTokens = new Set(item.content.toLowerCase().split(/\s+/).filter(t => !STOP_WORDS.has(t)));
        let matches = 0;
        for (const t of qTokens) {
          if (cTokens.has(t)) matches++;
        }
        score = qTokens.size > 0 ? (matches / qTokens.size) : 0;
      }

      // Also apply keyword boosting if exact phrases appear
      const lowerQuery = effectiveQuery.toLowerCase();
      const lowerContent = item.content.toLowerCase();
      if (lowerContent.includes(lowerQuery) && lowerQuery.length > 4) {
        score = Math.max(score, 0.95);
      } else {
        const words = lowerQuery.split(/\s+/).filter(w => w.length > 3 && !STOP_WORDS.has(w));
        const matchCount = words.filter(w => lowerContent.includes(w)).length;
        if (words.length > 0 && matchCount >= 2 && (matchCount / words.length) >= 0.75) {
          score = Math.max(score, 0.85);
        }
      }

      if (score > 0.15) {
        scored.push({
          id: item.id,
          entity_type: item.entity_type,
          entity_id: item.entity_id,
          content: item.content,
          metadata: item.metadata,
          score: Math.round(score * 100) / 100,
          verification_status: meta.verification_status || 'verified',
          citation: {
            source_type: meta.source || (item.entity_type === 'object' ? 'camera_scanner' : 'database_record'),
            entity: item.entity_type,
            title: meta.title || meta.name || item.content.substring(0, 30)
          }
        });
      }
    }

    // Rank by descending relevance score
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }
};

module.exports = VectorMemoryService;
