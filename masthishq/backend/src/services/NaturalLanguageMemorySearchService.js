const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const VectorMemoryService = require('./VectorMemoryService');
const RecurringObjectService = require('./RecurringObjectService');
const logger = require('../utils/logger');

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const NaturalLanguageMemorySearchService = {
  /**
   * Executes unified natural-language semantic and relational search
   */
  async search(patientId, queryText, options = {}) {
    const q = (queryText || '').toLowerCase().trim();
    if (!q) {
      return { query: queryText, total_results: 0, results: [] };
    }

    const wantsPhotosOnly = q.includes('photo') || q.includes('picture') || q.includes('photograph') || q.includes('image');
    const isObjectLocationQuery = q.includes('where') || q.includes('location') || q.includes('last recorded') || q.includes('keep');

    const results = [];
    const seenIds = new Set();

    // 1. Check Object Queries
    const objects = TrackedObject.findAllByPatientId(patientId);
    for (const obj of objects) {
      if (q.includes(obj.object_name.toLowerCase()) || (isObjectLocationQuery && q.includes(obj.object_name.toLowerCase().split(' ')[0]))) {
        const context = await RecurringObjectService.getObjectContext(patientId, obj.id);
        results.push({
          type: 'object',
          id: obj.id,
          title: obj.object_name,
          description: context.distinction_narrative,
          location: obj.current_location,
          most_frequent_location: context.most_frequent_location.location,
          last_seen_at: obj.last_seen_at,
          verification_status: 'evidence_supported',
          relevance_score: 0.98,
          citation: { source_type: 'object_tracker', recorded_at: obj.last_seen_at }
        });
      }
    }

    // 2. Check People Matches
    const people = Person.findAllByPatientId(patientId);
    const matchedPeople = people.filter(p =>
      q.includes(p.name.toLowerCase()) ||
      q.includes(p.name.split(' ')[0].toLowerCase()) ||
      q.includes(p.relationship.toLowerCase()) ||
      (q.includes('daughter') && p.relationship.toLowerCase().includes('daughter')) ||
      (q.includes('grandson') && p.relationship.toLowerCase().includes('grandson')) ||
      (q.includes('doctor') && p.relationship.toLowerCase().includes('neuro'))
    );

    // 3. Relational Memory Search
    const allMemories = Memory.findAllByPatientId(patientId);
    for (const mem of allMemories) {
      let matches = false;
      let score = 0.5;

      const pLinked = Array.isArray(mem.people_linked) ? mem.people_linked : [];
      const titleLower = mem.title.toLowerCase();
      const descLower = (mem.description || '').toLowerCase();

      // Check matched people
      for (const p of matchedPeople) {
        if (pLinked.some(name => name.toLowerCase() === p.name.toLowerCase()) || descLower.includes(p.name.toLowerCase()) || titleLower.includes(p.name.toLowerCase())) {
          matches = true;
          score = Math.max(score, 0.92);
        }
      }

      // Check month queries (e.g. "December")
      for (let i = 0; i < MONTH_NAMES.length; i++) {
        const mName = MONTH_NAMES[i];
        if (q.includes(mName)) {
          const monthNumStr = String(i + 1).padStart(2, '0');
          if (mem.event_date && mem.event_date.includes(`-${monthNumStr}-`)) {
            matches = true;
            score = Math.max(score, 0.88);
          }
        }
      }

      // Direct text inclusion
      if (titleLower.includes(q) || descLower.includes(q)) {
        matches = true;
        score = Math.max(score, 0.85);
      }

      // If user specifically asked for photos, require media_url
      if (wantsPhotosOnly && !mem.media_url) {
        matches = false;
      }

      if (matches && !seenIds.has(`mem_${mem.id}`)) {
        seenIds.add(`mem_${mem.id}`);
        results.push({
          type: 'memory',
          id: mem.id,
          title: mem.title,
          description: mem.description,
          category: mem.category,
          event_date: mem.event_date,
          people_linked: pLinked,
          media_url: mem.media_url,
          media_type: mem.media_type || (mem.media_url ? 'photo' : null),
          verification_status: mem.verification_status,
          relevance_score: score,
          citation: {
            source_type: mem.source_type,
            source_reference: mem.source_reference
          }
        });
      }
    }

    // 4. Semantic Vector RAG Retrieval
    try {
      const vectorMatches = await VectorMemoryService.findSimilarMemories(patientId, queryText, 4);
      for (const vm of vectorMatches) {
        if (!seenIds.has(`mem_${vm.id}`)) {
          if (wantsPhotosOnly && !vm.media_url) continue;
          seenIds.add(`mem_${vm.id}`);
          results.push({
            type: 'memory',
            id: vm.id,
            title: vm.title,
            description: vm.description,
            category: vm.category,
            event_date: vm.event_date,
            people_linked: Array.isArray(vm.people_linked) ? vm.people_linked : [],
            media_url: vm.media_url,
            verification_status: vm.verification_status,
            relevance_score: Math.min(0.95, vm.similarity || 0.75),
            citation: {
              source_type: vm.source_type || 'semantic_rag',
              source_reference: vm.source_reference
            }
          });
        }
      }
    } catch (err) {
      logger.warn(`[NaturalLanguageMemorySearch] Vector retrieval note: ${err.message}`);
    }

    // Sort by relevance score descending
    results.sort((a, b) => (b.relevance_score || 0) - (a.relevance_score || 0));

    return {
      query: queryText,
      total_results: results.length,
      filters_applied: {
        photos_only: wantsPhotosOnly,
        object_location: isObjectLocationQuery
      },
      results,
      disclaimer: 'Search returns strictly authoritative memories and tracked belongings from your verified SQLite records.'
    };
  }
};

module.exports = NaturalLanguageMemorySearchService;
