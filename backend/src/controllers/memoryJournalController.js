const Memory = require('../models/Memory');
const AuditLog = require('../models/AuditLog');
const KnowledgeGraphService = require('../services/KnowledgeGraphService');
const { sendSuccess, sendError } = require('../utils/response');

const memoryJournalController = {
  async getJournal(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { search, category, person, has_media, verified_only, sort_order = 'desc' } = req.query;

      const filters = {};
      if (category && category !== 'all') filters.category = category;
      if (search) filters.search = search;
      if (verified_only === 'true') filters.verification_status = 'verified';

      let memories = Memory.findAllByPatientId(patientId, filters);

      // Person filter
      if (person) {
        memories = memories.filter(m => {
          if (Array.isArray(m.people_linked)) {
            return m.people_linked.some(p => p.toLowerCase().includes(person.toLowerCase()));
          }
          return m.description && m.description.toLowerCase().includes(person.toLowerCase());
        });
      }

      // Media filter
      if (has_media === 'true') {
        memories = memories.filter(m => !!m.media_url);
      }

      // Chronological sort
      memories.sort((a, b) => {
        const da = a.event_date || a.created_at || '';
        const db = b.event_date || b.created_at || '';
        return sort_order === 'asc' ? da.localeCompare(db) : db.localeCompare(da);
      });

      // Compute related suggestions
      const journalEntries = memories.map(m => {
        const related = memories
          .filter(other => other.id !== m.id && (other.category === m.category || (Array.isArray(m.people_linked) && Array.isArray(other.people_linked) && m.people_linked.some(p => other.people_linked.includes(p)))))
          .slice(0, 3)
          .map(r => ({ id: r.id, title: r.title, event_date: r.event_date, category: r.category }));

        return {
          ...m,
          related_memories: related
        };
      });

      return sendSuccess(res, journalEntries, 'Memory journal retrieved');
    } catch (err) {
      next(err);
    }
  },

  async createEntry(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { title, description, category, event_date, media_url, media_type, people_linked, locations_linked, verification_status, source_type, source_reference } = req.body;

      if (!title || !description) {
        return sendError(res, 'Title and description are required', 400);
      }

      const validCategories = ['Family', 'Events', 'Places', 'Personal Experiences', 'Routine'];
      const cat = validCategories.includes(category) ? category : 'Personal Experiences';

      const memory = Memory.create({
        patientId,
        title: title.trim(),
        description: description.trim(),
        category: cat,
        eventDate: event_date || null,
        sourceType: source_type || (req.user.role === 'caregiver' ? 'caregiver_note' : 'patient_report'),
        sourceReference: source_reference || (req.user.role === 'caregiver' ? `Contributed by Caregiver: ${req.user.name}` : 'Personal memory journal'),
        peopleLinked: Array.isArray(people_linked) ? people_linked : (people_linked ? [people_linked] : []),
        objectsLinked: Array.isArray(locations_linked) ? locations_linked : [],
        locationsLinked: Array.isArray(locations_linked) ? locations_linked : [],
        verificationStatus: req.user.role === 'caregiver' ? (verification_status || 'caregiver_verified') : 'unverified',
        mediaUrl: media_url || null,
        mediaType: media_type || null
      });

      // Synchronize into Knowledge Graph
      try {
        await KnowledgeGraphService.syncMemory(memory);
      } catch (e) {
        // graph sync error is non-fatal
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'CREATE_JOURNAL_ENTRY',
        resourceType: 'memory_journal',
        resourceId: String(memory.id)
      });

      return sendSuccess(res, memory, 'Journal entry created', 201);
    } catch (err) {
      next(err);
    }
  },

  async updateEntry(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const memory = Memory.update(req.params.id, patientId, req.body);
      if (!memory) {
        return sendError(res, 'Memory entry not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'UPDATE_JOURNAL_ENTRY',
        resourceType: 'memory_journal',
        resourceId: String(memory.id)
      });

      return sendSuccess(res, memory, 'Journal entry updated');
    } catch (err) {
      next(err);
    }
  },

  async deleteEntry(req, res, next) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const success = Memory.delete(req.params.id, patientId);
      if (!success) {
        return sendError(res, 'Memory entry not found', 404);
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'DELETE_JOURNAL_ENTRY',
        resourceType: 'memory_journal',
        resourceId: req.params.id
      });

      return sendSuccess(res, { id: req.params.id }, 'Journal entry deleted');
    } catch (err) {
      next(err);
    }
  }
};

module.exports = memoryJournalController;
