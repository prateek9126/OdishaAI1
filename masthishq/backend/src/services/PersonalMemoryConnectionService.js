const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const KnowledgeGraph = require('../models/KnowledgeGraph');
const KnowledgeGraphService = require('./KnowledgeGraphService');
const logger = require('../utils/logger');

const PersonalMemoryConnectionService = {
  /**
   * Retrieves deep multi-entity connections for a specific memory
   */
  async getMemoryConnections(patientId, memoryId) {
    const memory = Memory.findById(memoryId, patientId);
    if (!memory) return null;

    // 1. Fetch all people associated with this memory
    const peopleList = Array.isArray(memory.people_linked) ? memory.people_linked : [];
    const allPeople = Person.findAllByPatientId(patientId);
    const connectedPeople = [];

    for (const pName of peopleList) {
      const match = allPeople.find(p => p.name.toLowerCase() === pName.toLowerCase());
      if (match) {
        connectedPeople.push({
          id: match.id,
          name: match.name,
          relationship: match.relationship,
          description: match.description,
          phone: match.phone,
          verification_status: match.verification_status
        });
      } else {
        connectedPeople.push({
          name: pName,
          relationship: 'Mentioned Individual',
          verification_status: 'unverified'
        });
      }
    }

    // 2. Fetch all objects mentioned or linked
    const allObjects = TrackedObject.findAllByPatientId(patientId);
    const connectedObjects = allObjects.filter(obj => {
      const oName = obj.object_name.toLowerCase();
      const inDesc = memory.description && memory.description.toLowerCase().includes(oName);
      const inTitle = memory.title && memory.title.toLowerCase().includes(oName);
      return inDesc || inTitle;
    });

    // 3. Find connected photographs / media
    const connectedMedia = [];
    if (memory.media_url) {
      connectedMedia.push({
        url: memory.media_url,
        type: memory.media_type || 'photo',
        description: memory.title
      });
    }

    // Also look for other memories sharing the same people or date that have media
    const allMemories = Memory.findAllByPatientId(patientId);
    const relatedPhotoMemories = allMemories.filter(m => {
      if (m.id === memory.id || !m.media_url) return false;
      const mPeople = Array.isArray(m.people_linked) ? m.people_linked : [];
      const sharesPeople = mPeople.some(p => peopleList.includes(p));
      const sharesDate = memory.event_date && m.event_date === memory.event_date;
      return sharesPeople || sharesDate;
    });

    for (const rpm of relatedPhotoMemories) {
      connectedMedia.push({
        url: rpm.media_url,
        type: rpm.media_type || 'photo',
        description: rpm.title,
        source_memory_id: rpm.id
      });
    }

    // 4. Chronologically adjacent memories (Timeline continuity)
    const chronologicalSiblings = allMemories
      .filter(m => m.id !== memory.id && m.event_date)
      .sort((a, b) => (a.event_date || '').localeCompare(b.event_date || ''));

    const currentIndex = chronologicalSiblings.findIndex(m => (m.event_date || '') >= (memory.event_date || ''));
    const previousMemory = currentIndex > 0 ? chronologicalSiblings[currentIndex - 1] : null;
    const nextMemory = currentIndex >= 0 && currentIndex < chronologicalSiblings.length ? chronologicalSiblings[currentIndex] : null;

    // 5. Generate understandable chronological story
    let storyNarrative = `On ${memory.event_date || 'an unrecorded date'}, "${memory.title}" took place. `;
    storyNarrative += memory.description ? `${memory.description} ` : '';

    if (connectedPeople.length > 0) {
      const names = connectedPeople.map(p => `${p.name} (${p.relationship})`).join(', ');
      storyNarrative += `Key people involved include: ${names}. `;
    }

    if (connectedObjects.length > 0) {
      const objNames = connectedObjects.map(o => o.object_name).join(', ');
      storyNarrative += `Related everyday objects identified: ${objNames}. `;
    }

    if (connectedMedia.length > 0) {
      storyNarrative += `There are ${connectedMedia.length} verified photographic/documentary evidence records available. `;
    }

    const timelinePrev = previousMemory ? { id: previousMemory.id, title: previousMemory.title, date: previousMemory.event_date } : null;
    const timelineNext = nextMemory ? { id: nextMemory.id, title: nextMemory.title, date: nextMemory.event_date } : null;

    return {
      memory: {
        id: memory.id,
        title: memory.title,
        event_date: memory.event_date,
        category: memory.category,
        verification_status: memory.verification_status,
        description: memory.description
      },
      memory_id: memory.id,
      title: memory.title,
      event_date: memory.event_date,
      category: memory.category,
      verification_status: memory.verification_status,
      description: memory.description,
      connected_people: connectedPeople,
      connected_objects: connectedObjects,
      connected_media: connectedMedia,
      timeline_context: {
        previous_event: timelinePrev,
        next_event: timelineNext
      },
      adjacent_events: [
        ...(timelinePrev ? [timelinePrev] : []),
        ...(timelineNext ? [timelineNext] : [])
      ],
      chronological_narrative: storyNarrative.trim(),
      source_reference: memory.source_reference,
      grounded_in_sqlite: true
    };
  },

  async findConnectionsByQuery(patientId, query) {
    return this.searchConnections(patientId, query);
  },

  /**
   * Deep multi-hop search connecting people, events, objects, dates, and locations
   */
  async searchConnections(patientId, query) {
    const q = (query || '').toLowerCase().trim();
    const memories = Memory.findAllByPatientId(patientId);
    const people = Person.findAllByPatientId(patientId);
    const objects = TrackedObject.findAllByPatientId(patientId);

    // Filter matching memories
    const matchedMemories = memories.filter(m => {
      const inTitle = m.title.toLowerCase().includes(q);
      const inDesc = m.description && m.description.toLowerCase().includes(q);
      const inCat = m.category.toLowerCase().includes(q);
      const inDate = m.event_date && m.event_date.includes(q);
      const inPeople = Array.isArray(m.people_linked) && m.people_linked.some(p => p.toLowerCase().includes(q));
      return inTitle || inDesc || inCat || inDate || inPeople;
    });

    // Filter matching people
    const matchedPeople = people.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.relationship.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
    );

    // Filter matching objects
    const matchedObjects = objects.filter(o =>
      o.object_name.toLowerCase().includes(q) ||
      (o.current_location && o.current_location.toLowerCase().includes(q))
    );

    // Connect them into multi-hop clusters
    const clusters = matchedMemories.map(m => {
      const pLinked = Array.isArray(m.people_linked) ? m.people_linked : [];
      const relatedPeople = people.filter(p => pLinked.includes(p.name));
      const relatedObjects = objects.filter(o => m.description && m.description.toLowerCase().includes(o.object_name.toLowerCase()));

      return {
        memory: {
          id: m.id,
          title: m.title,
          event_date: m.event_date,
          category: m.category,
          verification_status: m.verification_status,
          media_url: m.media_url
        },
        connected_people: relatedPeople.map(p => ({ id: p.id, name: p.name, relationship: p.relationship })),
        connected_objects: relatedObjects.map(o => ({ id: o.id, name: o.object_name, location: o.current_location }))
      };
    });

    return {
      query,
      total_memories_found: matchedMemories.length,
      total_people_found: matchedPeople.length,
      total_objects_found: matchedObjects.length,
      connected_clusters: clusters,
      grounded_in_sqlite: true
    };
  }
};

module.exports = PersonalMemoryConnectionService;
