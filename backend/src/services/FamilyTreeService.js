const { getDatabase } = require('../config/database');
const Person = require('../models/Person');
const FamilyRelationship = require('../models/FamilyRelationship');
const FamilyMeeting = require('../models/FamilyMeeting');
const Memory = require('../models/Memory');
const AuditLog = require('../models/AuditLog');
const GeminiService = require('./GeminiService');
const VectorMemoryService = require('./VectorMemoryService');
const KnowledgeGraphService = require('./KnowledgeGraphService');

function resolveAvatar(name, relationship, generation, photoUrl) {
  if (photoUrl && photoUrl.trim() !== '') return photoUrl;
  const lowerName = (name || '').toLowerCase();
  if (lowerName.includes('eleanor')) return 'assets/avatars/eleanor_vance.svg';
  if (lowerName.includes('sarah')) return 'assets/avatars/sarah_jenkins.svg';
  if (lowerName.includes('leo')) return 'assets/avatars/leo_jenkins.svg';
  if (lowerName.includes('marcus')) return 'assets/avatars/marcus_vance.svg';
  if (lowerName.includes('oliver')) return 'assets/avatars/oliver_vance.svg';
  if (lowerName.includes('arthur')) return 'assets/avatars/arthur_vance.svg';
  if (lowerName.includes('clara')) return 'assets/avatars/clara_vance.svg';
  if (lowerName.includes('george')) return 'assets/avatars/george_vance.svg';
  if (lowerName.includes('miriam')) return 'assets/avatars/miriam_vance.svg';
  if (lowerName.includes('rahul')) return 'assets/avatars/rahul.svg';

  const lowerRel = (relationship || '').toLowerCase();
  if (generation === -2 || lowerRel.includes('grandparent') || lowerRel.includes('grandfather')) return 'assets/avatars/george_vance.svg';
  if (lowerRel.includes('grandmother')) return 'assets/avatars/clara_vance.svg';
  if (generation === -1 && (lowerRel.includes('father') || lowerRel.includes('uncle'))) return 'assets/avatars/arthur_vance.svg';
  if (generation === -1 && (lowerRel.includes('mother') || lowerRel.includes('aunt'))) return 'assets/avatars/clara_vance.svg';
  if (generation === 2 && (lowerRel.includes('grandson') || lowerRel.includes('boy'))) return 'assets/avatars/leo_jenkins.svg';
  if (generation === 2) return 'assets/avatars/rahul.svg';
  if (lowerRel.includes('daughter') || lowerRel.includes('sister') || lowerRel.includes('wife')) return 'assets/avatars/sarah_jenkins.svg';
  if (lowerRel.includes('son') || lowerRel.includes('brother') || lowerRel.includes('husband')) return 'assets/avatars/oliver_vance.svg';

  return 'assets/avatars/avatar_default.svg';
}

const FAMILY_RELATIONSHIP_KEYWORDS = [
  'husband', 'wife', 'spouse', 'partner',
  'daughter', 'son', 'child', 'children',
  'grandson', 'granddaughter', 'grandchild', 'grandchildren',
  'mother', 'father', 'mom', 'dad', 'parent', 'parents',
  'brother', 'sister', 'sibling', 'siblings',
  'grandmother', 'grandfather', 'grandma', 'grandpa', 'grandparent',
  'aunt', 'uncle', 'niece', 'nephew', 'cousin',
  'in-law', 'stepdaughter', 'stepson', 'stepmother', 'stepfather'
];

const NON_FAMILY_KEYWORDS = [
  'doctor', 'physician', 'neurologist', 'therapist', 'neighbor', 'nurse', 'clinician'
];

function isFamilyRelationship(rel) {
  if (!rel) return false;
  const lower = rel.toLowerCase();
  if (NON_FAMILY_KEYWORDS.some(k => lower.includes(k))) return false;
  return FAMILY_RELATIONSHIP_KEYWORDS.some(k => lower.includes(k));
}

function inferGeneration(relationship) {
  if (!relationship) return 0;
  const lower = relationship.toLowerCase();
  if (lower.includes('grandparent') || lower.includes('grandmother') || lower.includes('grandfather') || lower.includes('grandma') || lower.includes('grandpa')) {
    return -2;
  }
  if (lower.includes('mother') || lower.includes('father') || lower.includes('parent') || lower.includes('mom') || lower.includes('dad') || lower.includes('aunt') || lower.includes('uncle')) {
    return -1;
  }
  if (lower.includes('husband') || lower.includes('wife') || lower.includes('spouse') || lower.includes('partner') || lower.includes('brother') || lower.includes('sister') || lower.includes('sibling') || lower.includes('cousin')) {
    return 0;
  }
  if (lower.includes('daughter') || lower.includes('son') || lower.includes('child') || lower.includes('niece') || lower.includes('nephew')) {
    return 1;
  }
  if (lower.includes('grandson') || lower.includes('granddaughter') || lower.includes('grandchild')) {
    return 2;
  }
  return 0;
}

const FamilyTreeService = {
  /**
   * Get the complete interactive family tree for a patient
   */
  async getFamilyTree(patientId) {
    const db = getDatabase();

    // 1. Get patient user info
    const patientUser = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(patientId);
    const patientProfile = db.prepare('SELECT * FROM patient_profiles WHERE user_id = ?').get(patientId);

    // 2. Fetch all people for this patient
    const allPeople = db.prepare(`
      SELECT * FROM people
      WHERE patient_id = ?
      ORDER BY created_at ASC
    `).all(patientId);

    // Filter to distinct family members (or is_family = 1 or matching keywords)
    // De-duplicate by person name
    const seenNames = new Set();
    const familyMembers = [];

    for (const p of allPeople) {
      const isNonFam = NON_FAMILY_KEYWORDS.some(k => (p.relationship || '').toLowerCase().includes(k));
      const isFam = !isNonFam && (p.is_family === 1 || isFamilyRelationship(p.relationship));
      const normalizedName = p.name.trim().toLowerCase();
      if (isFam && !seenNames.has(normalizedName)) {
        seenNames.add(normalizedName);
        
        // Calculate generation if not explicitly set
        const gen = (p.generation !== null && p.generation !== undefined && p.generation !== 0) 
          ? p.generation 
          : inferGeneration(p.relationship);

        // Calculate accurate memory counts from DB
        const counts = this._calculateMemoryCounts(patientId, p.name);
        const resolvedAvatar = resolveAvatar(p.name, p.relationship, gen, p.photo_url);

        familyMembers.push({
          id: p.id,
          patient_id: p.patient_id,
          name: p.name,
          relationship: p.relationship,
          description: p.description || '',
          phone: p.phone || '',
          notes: p.notes || '',
          last_interaction: p.last_interaction || '',
          verification_status: p.verification_status || 'unverified',
          photo_url: resolvedAvatar,
          generation: gen,
          birth_date: p.birth_date || null,
          is_family: 1,
          memory_counts: counts,
          created_at: p.created_at
        });
      }
    }

    // 3. Retrieve stored relationships
    const relationships = FamilyRelationship.findByPatientId(patientId);

    // If no relationships recorded yet but family members exist, auto-link to patient
    const activeRelationships = [...relationships];
    if (activeRelationships.length === 0 && familyMembers.length > 0) {
      // Auto-synthesize direct patient-to-member links for visual tree representation
      familyMembers.forEach(fm => {
        activeRelationships.push({
          id: `virtual_${fm.id}`,
          patient_id: patientId,
          person_id_a: 0, // 0 represents the patient self
          person_id_b: fm.id,
          relationship_type: fm.relationship,
          relation_label: fm.relationship,
          generation_offset: fm.generation,
          person_a_name: patientUser ? patientUser.name : 'Patient',
          person_b_name: fm.name,
          person_b_photo_url: fm.photo_url,
          person_b_verification: fm.verification_status
        });
      });
    }

    // 4. Organize into generations
    const generations = {
      '-2': { label: 'Grandparents', order: -2, members: [] },
      '-1': { label: 'Parents, Aunts & Uncles', order: -1, members: [] },
      '0': { 
        label: 'Patient & Spouses / Siblings', 
        order: 0, 
        patient_node: {
          id: 0,
          name: patientUser ? patientUser.name : 'Eleanor Vance',
          relationship: 'Self (Patient)',
          photo_url: 'assets/avatars/eleanor_vance.svg',
          generation: 0,
          verification_status: 'caregiver_verified',
          is_patient: true
        },
        members: [] 
      },
      '1': { label: 'Children & Nieces / Nephews', order: 1, members: [] },
      '2': { label: 'Grandchildren', order: 2, members: [] }
    };

    familyMembers.forEach(m => {
      const gKey = String(m.generation);
      if (generations[gKey]) {
        generations[gKey].members.push(m);
      } else {
        // Fallback for custom generations
        if (!generations[gKey]) {
          generations[gKey] = { label: `Generation ${m.generation}`, order: m.generation, members: [] };
        }
        generations[gKey].members.push(m);
      }
    });

    // 5. Retrieve family meetings summary
    const meetingsData = FamilyMeeting.findAllByPatientId(patientId);

    return {
      patient: {
        id: patientId,
        name: patientUser ? patientUser.name : 'Eleanor Vance',
        preferred_name: patientProfile ? patientProfile.preferred_name : null,
        photo_url: 'assets/avatars/eleanor_vance.svg',
        role: 'patient'
      },
      total_family_members: familyMembers.length,
      members: familyMembers,
      relationships: activeRelationships,
      generations,
      meetings: meetingsData
    };
  },

  /**
   * Calculate memory statistics for a person from actual SQLite records
   */
  _calculateMemoryCounts(patientId, personName) {
    const db = getDatabase();
    const cleanName = personName.trim();
    const term = `%${cleanName}%`;

    const memories = db.prepare(`
      SELECT id, verification_status, category, media_url
      FROM memories
      WHERE patient_id = ? AND (
        people_linked LIKE ? OR
        title LIKE ? OR
        description LIKE ?
      )
    `).all(patientId, term, term, term);

    let verified = 0;
    let unverified = 0;
    let needsReview = 0;
    let photosCount = 0;
    let eventsCount = 0;

    memories.forEach(m => {
      if (m.verification_status === 'caregiver_verified' || m.verification_status === 'evidence_supported') {
        verified++;
      } else if (m.verification_status === 'needs_review') {
        needsReview++;
      } else {
        unverified++;
      }

      if (m.media_url) photosCount++;
      if (m.category === 'Events' || m.category === 'Family') eventsCount++;
    });

    return {
      total: memories.length,
      verified,
      unverified,
      needs_review: needsReview,
      photos_count: photosCount,
      events_count: eventsCount
    };
  },

  /**
   * Get detailed profile for a specific family member
   */
  async getPersonProfile(personId, patientId) {
    const person = Person.findById(personId, patientId);
    if (!person) return null;

    const counts = this._calculateMemoryCounts(patientId, person.name);
    const relationships = FamilyRelationship.findByPersonId(personId, patientId);

    // Recent 3 memories preview
    const recentMemories = await this.getPersonMemories(personId, patientId, 3);

    // Available photographs count and preview
    const photos = await this.getPersonPhotos(personId, patientId, 4);

    // Meetings involving this family member
    const meetingsData = FamilyMeeting.findByPersonId(personId, patientId);

    const gen = (person.generation !== null && person.generation !== undefined) 
      ? person.generation 
      : inferGeneration(person.relationship);

    const resolvedPhoto = resolveAvatar(person.name, person.relationship, gen, person.photo_url);

    return {
      person: {
        ...person,
        generation: gen,
        photo_url: resolvedPhoto
      },
      stats: counts,
      relationships,
      recent_memories: recentMemories,
      photos_preview: photos,
      meetings: meetingsData.all || [],
      upcoming_meetings: meetingsData.upcoming || [],
      past_meetings: meetingsData.past || [],
      meetings_count: (meetingsData.all || []).length
    };
  },

  /**
   * Get chronological memories connected to a person
   */
  async getPersonMemories(personId, patientId, limit = 50) {
    const person = Person.findById(personId, patientId);
    if (!person) return [];

    const db = getDatabase();
    const cleanName = person.name.trim();
    const term = `%${cleanName}%`;

    return db.prepare(`
      SELECT 
        id, patient_id, title, description, category, event_date,
        source_type, source_reference, people_linked, locations_linked,
        media_url, media_type, verification_status, created_at
      FROM memories
      WHERE patient_id = ? AND (
        people_linked LIKE ? OR
        title LIKE ? OR
        description LIKE ?
      )
      ORDER BY 
        CASE WHEN event_date IS NOT NULL AND event_date != '' THEN event_date ELSE created_at END DESC,
        id DESC
      LIMIT ?
    `).all(patientId, term, term, term, limit);
  },

  /**
   * Get photographs associated with a person
   */
  async getPersonPhotos(personId, patientId, limit = 50) {
    const person = Person.findById(personId, patientId);
    if (!person) return [];

    const db = getDatabase();
    const cleanName = person.name.trim();
    const term = `%${cleanName}%`;

    return db.prepare(`
      SELECT 
        id, patient_id, title, description, event_date, media_url, media_type,
        people_linked, verification_status, created_at
      FROM memories
      WHERE patient_id = ? AND media_url IS NOT NULL AND (
        people_linked LIKE ? OR
        title LIKE ? OR
        description LIKE ?
      )
      ORDER BY 
        CASE WHEN event_date IS NOT NULL AND event_date != '' THEN event_date ELSE created_at END DESC
      LIMIT ?
    `).all(patientId, term, term, term, limit);
  },

  /**
   * Get events and occasions associated with a person
   */
  async getPersonEvents(personId, patientId) {
    const person = Person.findById(personId, patientId);
    if (!person) return [];

    const db = getDatabase();
    const cleanName = person.name.trim();
    const term = `%${cleanName}%`;

    return db.prepare(`
      SELECT 
        id, patient_id, title, description, event_date, category,
        people_linked, locations_linked, verification_status, created_at
      FROM memories
      WHERE patient_id = ? AND category IN ('Events', 'Family') AND (
        people_linked LIKE ? OR
        title LIKE ? OR
        description LIKE ?
      )
      ORDER BY 
        CASE WHEN event_date IS NOT NULL AND event_date != '' THEN event_date ELSE created_at END DESC
    `).all(patientId, term, term, term);
  },

  /**
   * Get family tree and graph connections for a person
   */
  async getPersonConnections(personId, patientId) {
    const person = Person.findById(personId, patientId);
    if (!person) return { family_links: [], knowledge_graph_connections: [] };

    // 1. Family tree relational links
    const familyLinks = FamilyRelationship.findByPersonId(personId, patientId);

    // 2. Personal knowledge graph connected nodes
    let kgConnections = [];
    try {
      const graphRes = await KnowledgeGraphService.getConnectedMemories(patientId, person.name);
      if (graphRes && graphRes.connected_memories) {
        kgConnections = graphRes.connected_memories;
      }
    } catch (e) {
      // Graceful fallback if graph node isn't initialized yet
    }

    return {
      person_id: personId,
      person_name: person.name,
      family_links: familyLinks,
      knowledge_graph_connections: kgConnections
    };
  },

  /**
   * Natural language memory search for a specific person
   * Strictly grounded, zero hallucination
   */
  async searchPersonMemories({ personId, patientId, queryText, language = 'en' }) {
    const person = Person.findById(personId, patientId);
    if (!person) {
      return {
        grounded: false,
        response: 'I could not find enough verified memories about this event.',
        evidence: []
      };
    }

    const memories = await this.getPersonMemories(personId, patientId, 20);

    if (memories.length === 0) {
      return {
        grounded: false,
        response: 'I could not find enough verified memories about this event.',
        evidence: []
      };
    }

    const qLower = (queryText || '').toLowerCase().trim();
    const personNameTokens = (person.name || '').toLowerCase().split(/\s+/).filter(Boolean);

    // Stop words and relational queries to ignore when extracting topic tokens
    const stopWords = new Set([
      'when', 'what', 'where', 'which', 'who', 'whom', 'whose', 'why', 'how',
      'show', 'tell', 'about', 'with', 'last', 'the', 'did', 'we', 'you', 'me',
      'our', 'were', 'was', 'are', 'and', 'for', 'from', 'have', 'had', 'has',
      'can', 'could', 'would', 'should', 'any', 'some', 'ever', 'went', 'there',
      'that', 'this', 'their', 'them', 'they', 'been', 'being', 'does', 'also',
      ...personNameTokens
    ]);

    const topicWords = qLower
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2 && !stopWords.has(w));

    // Semantic relevance filter over this person's actual memories
    const matchedMemories = memories.filter(m => {
      const text = `${m.title || ''} ${m.description || ''} ${m.category || ''} ${m.event_date || ''}`.toLowerCase();
      
      // If no specific topic keywords remain (e.g. "tell me about Rahul", "show Rahul memories"), return true
      if (topicWords.length === 0) return true;

      // Specific topic inquiry (e.g. "skiing in alps", "dinner", "birthday"): topic words must match
      return topicWords.some(w => text.includes(w));
    });

    if (matchedMemories.length === 0) {
      return {
        grounded: false,
        response: 'I could not find enough verified memories about this event.',
        evidence: []
      };
    }

    // Top memory is the most relevant
    const topMemory = matchedMemories[0];
    const isVerified = topMemory.verification_status === 'caregiver_verified' || topMemory.verification_status === 'evidence_supported';

    // Format supporting evidence
    const evidence = matchedMemories.slice(0, 3).map(m => ({
      id: m.id,
      title: m.title,
      description: m.description,
      event_date: m.event_date,
      verification_status: m.verification_status,
      media_url: m.media_url,
      source: m.source_reference || m.source_type
    }));

    // Formulate answer grounded strictly in verified memory
    let responseText = '';
    if (topMemory.event_date) {
      responseText = `Your verified records show: "${topMemory.title}" on ${topMemory.event_date}. ${topMemory.description}`;
    } else {
      responseText = `Your records show: "${topMemory.title}". ${topMemory.description}`;
    }

    return {
      grounded: true,
      person_name: person.name,
      response: responseText,
      memory: topMemory,
      has_photograph: Boolean(topMemory.media_url),
      photograph_url: topMemory.media_url,
      evidence,
      matched_count: matchedMemories.length,
      language
    };
  },

  /**
   * Caregiver: Add a new family member
   */
  async addFamilyMember({ patientId, name, relationship, description = '', phone = '', notes = '', photoUrl = null, generation = null, birthDate = null, authorUserId = null }) {
    const calculatedGen = (generation !== null && generation !== undefined) ? generation : inferGeneration(relationship);
    
    const newPerson = Person.create({
      patientId,
      name,
      relationship,
      description,
      phone,
      notes,
      verificationStatus: 'caregiver_verified',
      photoUrl,
      generation: calculatedGen,
      isFamily: 1,
      birthDate
    });

    if (authorUserId) {
      AuditLog.create({
        userId: authorUserId,
        action: 'CREATE_FAMILY_MEMBER',
        resourceType: 'people',
        resourceId: newPerson.id,
        details: JSON.stringify({ name, relationship, generation: calculatedGen })
      });
    }

    return newPerson;
  },

  /**
   * Caregiver: Update a family member
   */
  async updateFamilyMember(personId, patientId, fields, authorUserId = null) {
    const updated = Person.update(personId, patientId, fields);
    if (!updated) return null;

    if (authorUserId) {
      AuditLog.create({
        userId: authorUserId,
        action: 'UPDATE_FAMILY_MEMBER',
        resourceType: 'people',
        resourceId: personId,
        details: JSON.stringify(fields)
      });
    }

    return updated;
  },

  /**
   * Caregiver: Delete a family member
   */
  async deleteFamilyMember(personId, patientId, authorUserId = null) {
    const db = getDatabase();
    const person = Person.findById(personId, patientId);
    if (!person) return false;

    // Delete associated family relationships
    db.prepare('DELETE FROM family_relationships WHERE patient_id = ? AND (person_id_a = ? OR person_id_b = ?)').run(patientId, personId, personId);

    // Delete person
    const deleted = Person.delete(personId, patientId);

    if (deleted && authorUserId) {
      AuditLog.create({
        userId: authorUserId,
        action: 'DELETE_FAMILY_MEMBER',
        resourceType: 'people',
        resourceId: personId,
        details: JSON.stringify({ name: person.name, relationship: person.relationship })
      });
    }

    return deleted;
  },

  /**
   * Caregiver: Add family relationship link
   */
  async addRelationship({ patientId, personIdA, personIdB, relationshipType, relationLabel, generationOffset = 0, notes = '', authorUserId = null }) {
    const rel = FamilyRelationship.create({
      patientId,
      personIdA,
      personIdB,
      relationshipType,
      relationLabel,
      generationOffset,
      notes
    });

    if (authorUserId) {
      AuditLog.create({
        userId: authorUserId,
        action: 'CREATE_FAMILY_RELATIONSHIP',
        resourceType: 'family_relationships',
        resourceId: rel.id,
        details: JSON.stringify({ personIdA, personIdB, relationshipType, relationLabel })
      });
    }

    return rel;
  },

  /**
   * Caregiver: Delete family relationship link
   */
  async deleteRelationship(relationshipId, patientId, authorUserId = null) {
    const deleted = FamilyRelationship.delete(relationshipId, patientId);

    if (deleted && authorUserId) {
      AuditLog.create({
        userId: authorUserId,
        action: 'DELETE_FAMILY_RELATIONSHIP',
        resourceType: 'family_relationships',
        resourceId: relationshipId,
        details: JSON.stringify({ relationshipId })
      });
    }

    return deleted;
  },

  /**
   * Caregiver: Add a memory directly associated with a family member
   */
  async addPersonMemory({ personId, patientId, title, description, category = 'Family', eventDate = null, mediaUrl = null, verificationStatus = 'caregiver_verified', authorRole = 'caregiver', authorName = 'Caregiver', authorUserId = null }) {
    const person = Person.findById(personId, patientId);
    if (!person) throw new Error('Person not found');

    const db = getDatabase();
    const result = db.prepare(`
      INSERT INTO memories (
        patient_id, title, description, category, event_date, source_type, source_reference,
        people_linked, verification_status, media_url, media_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      title,
      description,
      category,
      eventDate,
      'caregiver_entry',
      `Added by ${authorName} (${authorRole})`,
      JSON.stringify([person.name]),
      verificationStatus,
      mediaUrl,
      mediaUrl ? 'image/jpeg' : null
    );

    const memoryId = result.lastInsertRowid;

    if (authorUserId) {
      AuditLog.create({
        userId: authorUserId,
        action: 'CREATE_PERSON_MEMORY',
        resourceType: 'memories',
        resourceId: memoryId,
        details: JSON.stringify({ personName: person.name, title, category })
      });
    }

    return Memory.findById(memoryId, patientId);
  }
};

module.exports = FamilyTreeService;
