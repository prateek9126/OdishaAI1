const Person = require('../models/Person');
const Memory = require('../models/Memory');
const { getDatabase } = require('../config/database');

const FamilyNetworkService = {
  /**
   * Retrieves complete family and relationship network with connected memories
   */
  async getFamilyNetwork(patientId) {
    const people = Person.findAllByPatientId(patientId);
    const memories = Memory.findAllByPatientId(patientId);

    return people.map(p => {
      // Find memories linked with this person
      const linkedMemories = memories.filter(m => {
        let inPeopleLinked = false;
        if (Array.isArray(m.people_linked)) {
          inPeopleLinked = m.people_linked.some(name => name.toLowerCase() === p.name.toLowerCase());
        }
        const inDescription = m.description && m.description.toLowerCase().includes(p.name.toLowerCase());
        const inTitle = m.title && m.title.toLowerCase().includes(p.name.toLowerCase());
        return inPeopleLinked || inDescription || inTitle;
      });

      return {
        id: p.id,
        name: p.name,
        relationship: p.relationship,
        description: p.description,
        phone: p.phone,
        last_interaction: p.last_interaction,
        notes: p.notes,
        verification_status: p.verification_status,
        connected_memories_count: linkedMemories.length,
        related_memories: linkedMemories,
        recent_memory_title: linkedMemories[0] ? linkedMemories[0].title : null,
        has_media: linkedMemories.some(m => !!m.media_url)
      };
    });
  },

  /**
   * Retrieves all contextual memories and shared events for a specific person
   */
  async getPersonMemories(patientId, personId) {
    const person = Person.findById(personId, patientId);
    if (!person) return null;

    const memories = Memory.findAllByPatientId(patientId);
    const linked = memories.filter(m => {
      let inPeopleLinked = false;
      if (Array.isArray(m.people_linked)) {
        inPeopleLinked = m.people_linked.some(name => name.toLowerCase() === person.name.toLowerCase());
      }
      const inDescription = m.description && m.description.toLowerCase().includes(person.name.toLowerCase());
      const inTitle = m.title && m.title.toLowerCase().includes(person.name.toLowerCase());
      return inPeopleLinked || inDescription || inTitle;
    });

    return {
      person: {
        id: person.id,
        name: person.name,
        relationship: person.relationship,
        description: person.description,
        verification_status: person.verification_status,
        notes: person.notes
      },
      memories: linked,
      total_memories: linked.length
    };
  }
};

module.exports = FamilyNetworkService;
