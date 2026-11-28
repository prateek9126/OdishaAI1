const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const Routine = require('../models/Routine');
const logger = require('../utils/logger');

const IntelligentTimelineService = {
  /**
   * Retrieves chronological memory timeline with multi-scale views and filtering
   */
  async getIntelligentTimeline(patientId, options = {}) {
    const {
      view = 'all', // 'day', 'week', 'month', 'milestones', 'all'
      date = null,
      person = null,
      object = null,
      location = null,
      search = null
    } = options;

    const memories = Memory.findAllByPatientId(patientId);
    let events = [];

    // Map memories into timeline event format
    for (const m of memories) {
      const isUnverified = m.verification_status === 'unverified' || m.verification_status === 'needs_review';
      const isMilestone = m.category === 'Events' || m.category === 'Family' ||
        (m.title && (m.title.toLowerCase().includes('wedding') || m.title.toLowerCase().includes('birthday') || m.title.toLowerCase().includes('anniversary') || m.title.toLowerCase().includes('graduation')));

      events.push({
        id: `memory_${m.id}`,
        source_id: m.id,
        source_type: 'memory',
        title: m.title,
        date: m.event_date || m.created_at ? m.event_date || m.created_at.split('T')[0] : 'Historical',
        category: m.category,
        description: m.description,
        people: Array.isArray(m.people_linked) ? m.people_linked : [],
        media_url: m.media_url,
        media_type: m.media_type || (m.media_url ? 'photo' : null),
        verification_status: m.verification_status,
        is_uncertain: isUnverified,
        uncertainty_note: isUnverified ? 'Connection pending caregiver review' : null,
        is_milestone: isMilestone
      });
    }

    // Include routine completion milestones if view is 'day'
    if (view === 'day' && date) {
      const routines = Routine.findAllByPatientId(patientId, { includeCompletionsForDate: date });
      for (const r of routines) {
        if (r.is_completed) {
          events.push({
            id: `routine_${r.id}`,
            source_id: r.id,
            source_type: 'routine',
            title: `Completed Routine: ${r.title}`,
            date: date,
            category: r.category || 'Routine',
            description: `Routine scheduled for ${r.scheduled_time} was verified completed.`,
            people: [],
            verification_status: 'caregiver_verified',
            is_uncertain: false,
            is_milestone: false
          });
        }
      }
    }

    // Apply Filters
    if (person && person !== 'all') {
      events = events.filter(e => e.people.some(p => p.toLowerCase().includes(person.toLowerCase())) || e.description.toLowerCase().includes(person.toLowerCase()));
    }

    if (object && object !== 'all') {
      events = events.filter(e => e.description.toLowerCase().includes(object.toLowerCase()) || e.title.toLowerCase().includes(object.toLowerCase()));
    }

    if (search) {
      const q = search.toLowerCase();
      events = events.filter(e => e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q));
    }

    // View specific filtering
    if (view === 'milestones') {
      events = events.filter(e => e.is_milestone);
    } else if (view === 'day' && date) {
      events = events.filter(e => e.date === date);
    } else if (view === 'month' && date) {
      const monthPrefix = date.substring(0, 7); // 'YYYY-MM'
      events = events.filter(e => e.date && e.date.startsWith(monthPrefix));
    }

    // Sort chronologically (most recent first by default)
    events.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    // Compute period breakdown metrics
    const stats = {
      total_events: events.length,
      milestones_count: events.filter(e => e.is_milestone).length,
      photos_count: events.filter(e => !!e.media_url).length,
      uncertain_count: events.filter(e => e.is_uncertain).length
    };

    return {
      view,
      filter_date: date,
      stats,
      events,
      disclaimer: 'Uncertain or pending memories are explicitly labeled to preserve autobiographical truth without algorithmic hallucination.'
    };
  },

  /**
   * Retrieves detailed timeline node with adjacent events and connected memories
   */
  async getEventDetail(patientId, eventId) {
    const rawId = String(eventId).replace(/^memory_/, '');
    const memory = Memory.findById(rawId, patientId);
    if (!memory) return null;

    const allMemories = Memory.findAllByPatientId(patientId);
    const related = allMemories.filter(m => m.id !== memory.id && (m.category === memory.category || (Array.isArray(m.people_linked) && Array.isArray(memory.people_linked) && m.people_linked.some(p => memory.people_linked.includes(p)))));

    return {
      event: {
        id: `memory_${memory.id}`,
        title: memory.title,
        date: memory.event_date,
        category: memory.category,
        description: memory.description,
        people: Array.isArray(memory.people_linked) ? memory.people_linked : [],
        media_url: memory.media_url,
        verification_status: memory.verification_status,
        is_uncertain: memory.verification_status === 'unverified' || memory.verification_status === 'needs_review'
      },
      connected_events: related.slice(0, 4).map(r => ({
        id: `memory_${r.id}`,
        title: r.title,
        date: r.event_date,
        category: r.category
      }))
    };
  }
};

module.exports = IntelligentTimelineService;
