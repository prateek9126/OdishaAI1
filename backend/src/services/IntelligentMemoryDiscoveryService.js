const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const logger = require('../utils/logger');

const IntelligentMemoryDiscoveryService = {
  /**
   * Generates grounded discovery categories based solely on actual stored records
   */
  async getDiscoveryHub(patientId) {
    const allMemories = Memory.findAllByPatientId(patientId);
    const allPeople = Person.findAllByPatientId(patientId);

    // 1. Group by Verified People / Family Members
    const byPerson = [];
    for (const person of allPeople) {
      const pNameLower = person.name.toLowerCase();
      const memoriesForPerson = allMemories.filter(m => {
        let linked = [];
        try {
          linked = typeof m.people_linked === 'string' ? JSON.parse(m.people_linked) : (m.people_linked || []);
        } catch (e) {}
        const matchesLinked = linked.some(n => n.toLowerCase().includes(pNameLower) || pNameLower.includes(n.toLowerCase()));
        const matchesText = (m.description || '').toLowerCase().includes(pNameLower);
        return matchesLinked || matchesText;
      });

      if (memoriesForPerson.length > 0) {
        byPerson.push({
          person_id: person.id,
          person_name: person.name,
          relationship: person.relationship,
          verification_status: person.verification_status,
          memory_count: memoriesForPerson.length,
          preview_memories: memoriesForPerson.slice(0, 3).map(m => ({
            id: m.id,
            title: m.title,
            event_date: m.event_date,
            has_photo: Boolean(m.media_url)
          }))
        });
      }
    }

    // 2. Group by Months (e.g. "November 2026", "October 2026")
    const monthsMap = {};
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    for (const mem of allMemories) {
      if (mem.event_date) {
        try {
          const d = new Date(mem.event_date);
          const key = `${monthNames[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
          if (!monthsMap[key]) {
            monthsMap[key] = { label: key, memories: [] };
          }
          monthsMap[key].memories.push(mem);
        } catch (e) {}
      }
    }

    const byMonth = Object.values(monthsMap).map(grp => ({
      period: grp.label,
      count: grp.memories.length,
      memories: grp.memories.slice(0, 3).map(m => ({
        id: m.id,
        title: m.title,
        event_date: m.event_date,
        category: m.category,
        verification_status: m.verification_status
      }))
    }));

    // 3. Family Celebrations & Special Gatherings
    const celebrations = allMemories.filter(m => {
      const lower = `${m.title || ''} ${m.description || ''} ${m.category || ''}`.toLowerCase();
      return lower.includes('dinner') || lower.includes('gathering') || lower.includes('party') ||
             lower.includes('wedding') || lower.includes('anniversary') || lower.includes('birthday');
    }).map(m => ({
      id: m.id,
      title: m.title,
      event_date: m.event_date,
      category: m.category,
      verification_status: m.verification_status,
      has_photo: Boolean(m.media_url),
      media_url: m.media_url
    }));

    // 4. Photograph Collections
    const photoMemories = allMemories.filter(m => Boolean(m.media_url)).map(m => ({
      id: m.id,
      title: m.title,
      event_date: m.event_date,
      media_url: m.media_url,
      verification_status: m.verification_status
    }));

    // 5. Milestones
    const milestones = allMemories.filter(m => {
      const isEvent = m.category === 'Events' || m.category === 'Family';
      const isVerified = m.verification_status === 'caregiver_verified' || m.verification_status === 'evidence_supported';
      return isEvent && isVerified;
    }).map(m => ({
      id: m.id,
      title: m.title,
      event_date: m.event_date,
      category: m.category,
      verification_status: m.verification_status
    }));

    return {
      total_memories_discovered: allMemories.length,
      by_family_member: byPerson,
      by_month: byMonth,
      celebrations: celebrations.slice(0, 6),
      photo_collections: photoMemories,
      milestones: milestones.slice(0, 6),
      disclaimer: 'All memory discovery suggestions are generated solely from your stored, verified records.'
    };
  }
};

module.exports = IntelligentMemoryDiscoveryService;
