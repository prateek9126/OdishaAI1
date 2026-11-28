const UncertaintyRecord = require('../models/UncertaintyRecord');
const Person = require('../models/Person');
const Memory = require('../models/Memory');
const TrackedObject = require('../models/TrackedObject');
const logger = require('../utils/logger');

const UncertaintyManagementService = {
  /**
   * Evaluates a patient inquiry or retrieval result for ambiguities, gaps, or conflicts
   */
  async evaluateQueryUncertainty(patientId, queryText, retrievalResults = {}) {
    const q = (queryText || '').toLowerCase().trim();
    const people = Person.findAllByPatientId(patientId);

    // 1. Check for Ambiguous Person Names (e.g., query mentions "Rahul" when multiple distinct people match)
    const uniquePeopleMap = new Map();
    for (const p of people) {
      const cleanName = p.name.trim().toLowerCase();
      if (!uniquePeopleMap.has(cleanName)) {
        uniquePeopleMap.set(cleanName, p);
      }
    }
    const uniquePeople = Array.from(uniquePeopleMap.values());

    // Check if query specifies an exact full name
    const exactFullNameMatches = uniquePeople.filter(p => {
      const pName = p.name.toLowerCase();
      const regex = new RegExp(`\\b${pName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
      return regex.test(q);
    });

    let matchingPeople = [];
    if (exactFullNameMatches.length === 1) {
      // Unambiguous: user specified the exact full name
      matchingPeople = [];
    } else if (exactFullNameMatches.length > 1) {
      matchingPeople = exactFullNameMatches;
    } else {
      // Check for first name matches
      const partialMatches = uniquePeople.filter(p => {
        const pFirst = p.name.split(' ')[0].toLowerCase();
        if (pFirst.length < 3) return false;
        const regex = new RegExp(`\\b${pFirst}\\b`, 'i');
        return regex.test(q);
      });
      if (partialMatches.length > 1) {
        matchingPeople = partialMatches;
      }
    }

    if (matchingPeople.length > 1) {
      const candidates = matchingPeople.map(p => ({
        id: p.id,
        name: p.name,
        relationship: p.relationship,
        description: p.description
      }));

      const optionsText = candidates.map(c => `"${c.name}" (${c.relationship})`).join(' or ');
      const clarification = `I found more than one person matching that name in your records: ${optionsText}. Which person would you like to review?`;

      // Log to uncertainty queue
      const record = UncertaintyRecord.create({
        patientId,
        uncertaintyType: 'ambiguous_entity',
        queryOrContext: queryText,
        details: `Query matched ${candidates.length} distinct people in registry: ${candidates.map(c => c.name).join(', ')}`,
        clarificationPrompt: clarification,
        candidates
      });

      return {
        has_uncertainty: true,
        uncertainty_type: 'ambiguous_entity',
        clarification_needed: true,
        clarification_prompt: clarification,
        candidates,
        record_id: record.id
      };
    }

    // 2. Check for Conflicting Memory Dates (e.g., multiple memories with the same title or event with conflicting dates)
    const memories = Memory.findAllByPatientId(patientId);
    const relatedMemories = memories.filter(m => q.includes(m.title.toLowerCase()) || (m.description && q.includes(m.description.toLowerCase())));

    if (relatedMemories.length >= 2) {
      const distinctDates = Array.from(new Set(relatedMemories.map(m => m.event_date).filter(Boolean)));
      if (distinctDates.length >= 2) {
        const clarification = `I found conflicting dates recorded for this event (${distinctDates.join(' vs ')}). I have flagged this for your caregiver Sarah to verify.`;

        const record = UncertaintyRecord.create({
          patientId,
          uncertaintyType: 'conflicting_dates',
          queryOrContext: queryText,
          details: `Multiple records contain divergent event dates: ${distinctDates.join(', ')}`,
          clarificationPrompt: clarification,
          candidates: relatedMemories.map(m => ({ id: m.id, title: m.title, date: m.event_date }))
        });

        return {
          has_uncertainty: true,
          uncertainty_type: 'conflicting_dates',
          clarification_needed: true,
          clarification_prompt: clarification,
          candidates: relatedMemories,
          record_id: record.id
        };
      }
    }

    // 3. Check for Unverified-Only Memories (all candidate evidence is pending review)
    if (retrievalResults.memories && retrievalResults.memories.length > 0) {
      const allUnverified = retrievalResults.memories.every(m => m.verification_status === 'unverified' || m.verification_status === 'needs_review');
      if (allUnverified) {
        const clarification = `I found preliminary records regarding this topic, but they have not yet been verified by your caregiver. Would you like me to share the unconfirmed notes, or wait for verification?`;

        const record = UncertaintyRecord.create({
          patientId,
          uncertaintyType: 'unverified_only',
          queryOrContext: queryText,
          details: `Retrieval returned solely unverified records: ${retrievalResults.memories.map(m => m.id).join(', ')}`,
          clarificationPrompt: clarification,
          candidates: retrievalResults.memories
        });

        return {
          has_uncertainty: true,
          uncertainty_type: 'unverified_only',
          clarification_needed: true,
          clarification_prompt: clarification,
          candidates: retrievalResults.memories,
          record_id: record.id
        };
      }
    }

    // 4. Missing Memory / No Matching Record
    if (retrievalResults.is_empty_retrieval) {
      const clarification = `I checked your verified autobiographical records and could not find information about "${queryText}". I will not guess or manufacture details. Would you like me to note this for your caregiver to add?`;

      const record = UncertaintyRecord.create({
        patientId,
        uncertaintyType: 'missing_memory',
        queryOrContext: queryText,
        details: `Zero matching memory records found in database for query "${queryText}"`,
        clarificationPrompt: clarification
      });

      return {
        has_uncertainty: true,
        uncertainty_type: 'missing_memory',
        clarification_needed: false,
        clarification_prompt: clarification,
        record_id: record.id
      };
    }

    return {
      has_uncertainty: false
    };
  },

  /**
   * Retrieves pending items for the Caregiver Review Queue
   */
  async getCaregiverReviewQueue(patientId) {
    return UncertaintyRecord.findAllByPatientId(patientId, { pendingOnly: true });
  },

  /**
   * Caregiver resolves an uncertainty record
   */
  async resolveUncertainty(patientId, recordId, { status = 'resolved_by_caregiver', notes = '' }) {
    return UncertaintyRecord.resolve(recordId, patientId, { status, notes });
  }
};

module.exports = UncertaintyManagementService;
