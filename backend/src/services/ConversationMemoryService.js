const ConversationContext = require('../models/ConversationContext');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const Memory = require('../models/Memory');
const logger = require('../utils/logger');

const ConversationMemoryService = {
  /**
   * Resolves references in a query using active conversation context
   */
  async resolveQueryReferences(patientId, queryText) {
    const activeContext = ConversationContext.getActive(patientId);
    if (!activeContext) {
      return {
        original_query: queryText,
        resolved_query: queryText,
        has_resolution: false,
        active_entity: null
      };
    }

    let resolved = queryText;
    let hasResolution = false;
    const lower = queryText.toLowerCase();

    // 1. Resolve Person Pronouns (he, she, him, her, his, we)
    if (activeContext.active_entity_type === 'person' && activeContext.active_entity_name) {
      const name = activeContext.active_entity_name;
      const meta = activeContext.context_metadata || {};

      // Match whole words
      if (/\bwhat did we do\b/i.test(resolved)) {
        resolved = `what did I do with ${name}${meta.active_date ? ' on ' + meta.active_date : ''}?`;
        hasResolution = true;
      } else if (/\bwhere did we go\b/i.test(resolved)) {
        resolved = `where did I go with ${name}${meta.active_date ? ' on ' + meta.active_date : ''}?`;
        hasResolution = true;
      } else if (/\bwhat did we discuss\b/i.test(resolved)) {
        resolved = `what did I discuss with ${name}${meta.active_date ? ' on ' + meta.active_date : ''}?`;
        hasResolution = true;
      }

      if (/\b(he|she)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(he|she)\b/gi, name);
        hasResolution = true;
      }
      if (/\b(him|her)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(him|her)\b/gi, name);
        hasResolution = true;
      }
      if (/\b(his|her)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(his|her)\b/gi, `${name}'s`);
        hasResolution = true;
      }
      if (/\b(we)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(we)\b/gi, `I and ${name}`);
        hasResolution = true;
      }
      if (/\b(that person|this person)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(that person|this person)\b/gi, name);
        hasResolution = true;
      }
    }

    // 2. Resolve Object Pronouns (it, them, those)
    if (activeContext.active_entity_type === 'object' && activeContext.active_entity_name) {
      const oName = activeContext.active_entity_name;
      if (/\b(it|them|those)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(it|them|those)\b/gi, oName);
        hasResolution = true;
      }
      if (/\b(that item|this item|that object)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(that item|this item|that object)\b/gi, oName);
        hasResolution = true;
      }
    }

    // 3. Resolve Temporal References (that day, then, that date, that time)
    const meta = activeContext.context_metadata || {};
    if (meta.active_date) {
      if (/\b(that day|that date|then|at that time)\b/i.test(resolved)) {
        resolved = resolved.replace(/\b(that day|that date|then|at that time)\b/gi, `on ${meta.active_date}`);
        hasResolution = true;
      }
    }

    return {
      original_query: queryText,
      resolved_query: resolved,
      has_resolution: hasResolution,
      active_entity: {
        type: activeContext.active_entity_type,
        id: activeContext.active_entity_id,
        name: activeContext.active_entity_name,
        metadata: meta
      }
    };
  },

  /**
   * Updates conversation memory session with new turn entities
   */
  async updateContextFromTurn(patientId, queryText, responseText, detectedEntities = {}) {
    let entityType = detectedEntities.type || null;
    let entityId = detectedEntities.id || null;
    let entityName = detectedEntities.name || null;
    const metadata = detectedEntities.metadata || {};

    // If not explicitly provided, extract entity from query first, then fallback to response
    if (!entityName) {
      const people = Person.findAllByPatientId(patientId);
      // Priority 1: Direct mention in the query
      for (const p of people) {
        if (queryText.toLowerCase().includes(p.name.toLowerCase())) {
          entityType = 'person';
          entityId = p.id;
          entityName = p.name;
          metadata.relationship = p.relationship;
          break;
        }
      }

      // Priority 2: Direct object mention in the query
      if (!entityName) {
        const objects = TrackedObject.findAllByPatientId(patientId);
        for (const o of objects) {
          if (queryText.toLowerCase().includes(o.object_name.toLowerCase())) {
            entityType = 'object';
            entityId = o.id;
            entityName = o.object_name;
            break;
          }
        }
      }

      // Priority 3: Mention in the response if not found in query
      if (!entityName) {
        for (const p of people) {
          if (responseText.toLowerCase().includes(p.name.toLowerCase())) {
            entityType = 'person';
            entityId = p.id;
            entityName = p.name;
            metadata.relationship = p.relationship;
            break;
          }
        }
      }

      if (!entityName) {
        const objects = TrackedObject.findAllByPatientId(patientId);
        for (const o of objects) {
          if (responseText.toLowerCase().includes(o.object_name.toLowerCase())) {
            entityType = 'object';
            entityId = o.id;
            entityName = o.object_name;
            break;
          }
        }
      }
    }

    // Check for date mentions in response (e.g. 2026-11-15, 12 November)
    const dateMatch = responseText.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December))\b/i);
    if (dateMatch) {
      metadata.active_date = dateMatch[1];
    }

    return ConversationContext.updateContext({
      patientId,
      activeEntityType: entityType,
      activeEntityId: entityId,
      activeEntityName: entityName,
      lastQuery: queryText,
      lastResponse: responseText,
      contextMetadata: metadata,
      ttlMinutes: 30
    });
  },

  /**
   * Resets active conversation session
   */
  async resetContext(patientId) {
    return ConversationContext.clearContext(patientId);
  }
};

module.exports = ConversationMemoryService;
