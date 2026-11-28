const KnowledgeGraph = require('../models/KnowledgeGraph');
const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const User = require('../models/User');
const logger = require('../utils/logger');

const KnowledgeGraphService = {
  /**
   * Synchronizes SQLite records into structured knowledge graph nodes & edges
   */
  async syncPatientGraph(patientId) {
    logger.info(`[KnowledgeGraphService] Building Personal Knowledge Graph for patient ${patientId}...`);

    const patient = User.findById(patientId);
    if (!patient) return null;

    // Reset graph for fresh rebuild from authoritative SQLite records
    KnowledgeGraph.clearPatientGraph(patientId);

    // 1. Root Patient Node
    const patientNode = KnowledgeGraph.createNode({
      patient_id: patientId,
      node_type: 'Person',
      name: patient.name,
      attributes: { role: 'patient', email: patient.email }
    });

    const nodeCache = new Map(); // key -> node
    nodeCache.set(`person:patient`, patientNode);

    // 2. People & Relationships
    const people = Person.findAllByPatientId(patientId);
    for (const p of people) {
      const pNode = KnowledgeGraph.createNode({
        patient_id: patientId,
        node_type: 'Person',
        name: p.name,
        attributes: {
          relationship: p.relationship,
          description: p.description,
          phone: p.phone,
          verification_status: p.verification_status,
          sqlite_id: p.id
        }
      });
      nodeCache.set(`person:${p.id}`, pNode);
      nodeCache.set(`person_name:${p.name.toLowerCase()}`, pNode);

      // Connect person to patient with their relationship
      const relType = (p.relationship || 'RELATED_TO').toUpperCase().replace(/\s+/g, '_');
      KnowledgeGraph.createEdge({
        patient_id: patientId,
        source_node_id: pNode.id,
        target_node_id: patientNode.id,
        relationship: `${relType}_OF`,
        weight: 1.0,
        metadata: { source: 'people_registry' }
      });
    }

    // 3. Tracked Objects & Locations
    const objects = TrackedObject.findAllByPatientId(patientId);
    for (const obj of objects) {
      const objNode = KnowledgeGraph.createNode({
        patient_id: patientId,
        node_type: 'Object',
        name: obj.object_name,
        attributes: {
          description: obj.description,
          current_location: obj.current_location,
          last_seen_at: obj.last_seen_at,
          sqlite_id: obj.id
        }
      });

      // Belongs to patient
      KnowledgeGraph.createEdge({
        patient_id: patientId,
        source_node_id: objNode.id,
        target_node_id: patientNode.id,
        relationship: 'BELONGS_TO',
        weight: 1.0
      });

      // Location node
      if (obj.current_location) {
        let locNode = nodeCache.get(`place:${obj.current_location.toLowerCase()}`);
        if (!locNode) {
          locNode = KnowledgeGraph.createNode({
            patient_id: patientId,
            node_type: 'Place',
            name: obj.current_location,
            attributes: { type: 'domestic_location' }
          });
          nodeCache.set(`place:${obj.current_location.toLowerCase()}`, locNode);
        }

        KnowledgeGraph.createEdge({
          patient_id: patientId,
          source_node_id: objNode.id,
          target_node_id: locNode.id,
          relationship: 'LAST_SEEN_AT',
          weight: 0.9,
          metadata: { timestamp: obj.last_seen_at }
        });
      }
    }

    // 4. Autobiographical Memories, Events, Places, Dates
    const memories = Memory.findAllByPatientId(patientId);
    for (const m of memories) {
      const eventNode = KnowledgeGraph.createNode({
        patient_id: patientId,
        node_type: 'Event',
        name: m.title,
        attributes: {
          description: m.description,
          category: m.category,
          event_date: m.event_date,
          verification_status: m.verification_status,
          source: m.source_reference || m.source_type,
          sqlite_id: m.id
        }
      });

      // Connect Event to Patient
      KnowledgeGraph.createEdge({
        patient_id: patientId,
        source_node_id: patientNode.id,
        target_node_id: eventNode.id,
        relationship: 'EXPERIENCED',
        weight: 1.0
      });

      // Date node
      if (m.event_date) {
        let dateNode = nodeCache.get(`date:${m.event_date}`);
        if (!dateNode) {
          dateNode = KnowledgeGraph.createNode({
            patient_id: patientId,
            node_type: 'Date',
            name: m.event_date,
            attributes: { date_string: m.event_date }
          });
          nodeCache.set(`date:${m.event_date}`, dateNode);
        }

        KnowledgeGraph.createEdge({
          patient_id: patientId,
          source_node_id: eventNode.id,
          target_node_id: dateNode.id,
          relationship: 'HAPPENED_ON',
          weight: 1.0
        });
      }

      // Connect linked people to Event
      const linkedPeople = Array.isArray(m.people_linked) ? m.people_linked : [];
      for (const personName of linkedPeople) {
        let pNode = nodeCache.get(`person_name:${personName.toLowerCase()}`);
        if (!pNode) {
          // Find matching person
          const found = people.find(p => p.name.toLowerCase().includes(personName.toLowerCase()));
          if (found) {
            pNode = nodeCache.get(`person:${found.id}`);
          }
        }

        if (pNode) {
          KnowledgeGraph.createEdge({
            patient_id: patientId,
            source_node_id: pNode.id,
            target_node_id: eventNode.id,
            relationship: 'ATTENDED',
            weight: 1.0
          });
        }
      }
    }

    logger.info(`[KnowledgeGraphService] Knowledge graph initialized for patient ${patientId}`);
    return this.getFullGraph(patientId);
  },

  /**
   * Retrieves the full graph structure (nodes + edges) for frontend visualizer
   */
  async getFullGraph(patientId) {
    let nodes = KnowledgeGraph.getNodesByPatient(patientId);
    let edges = KnowledgeGraph.getEdgesByPatient(patientId);

    if (!nodes || nodes.length === 0) {
      await this.syncPatientGraph(patientId);
      nodes = KnowledgeGraph.getNodesByPatient(patientId);
      edges = KnowledgeGraph.getEdgesByPatient(patientId);
    }

    return {
      nodes,
      edges,
      stats: {
        total_nodes: nodes.length,
        total_edges: edges.length,
        people_nodes: nodes.filter(n => n.node_type === 'Person').length,
        event_nodes: nodes.filter(n => n.node_type === 'Event').length,
        object_nodes: nodes.filter(n => n.node_type === 'Object').length,
        place_nodes: nodes.filter(n => n.node_type === 'Place').length
      }
    };
  },

  /**
   * Natural Language Query over Graph data
   */
  async queryGraph(patientId, queryText) {
    const q = (queryText || '').toLowerCase();
    const graph = await this.getFullGraph(patientId);

    const STOP_WORDS = new Set([
      'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of', 'or', 'by',
      'what', 'who', 'where', 'when', 'how', 'why', 'this', 'that', 'my', 'your', 'his', 'her',
      'with', 'from', 'as', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
      'do', 'does', 'did', 'but', 'not', 'so', 'can', 'could', 'would', 'should', 'all', 'any'
    ]);

    // Identify target entities in the graph (excluding stop words)
    const matchedNodes = graph.nodes.filter(n => {
      const name = n.name.toLowerCase();
      if (name.length > 3 && q.includes(name)) return true;
      const parts = name.split(/\s+/).filter(p => p.length > 2 && !STOP_WORDS.has(p));
      return parts.some(p => q.includes(p));
    });

    if (matchedNodes.length === 0) {
      return {
        query: queryText,
        found: false,
        relationships: [],
        message: 'No direct entities from your Knowledge Graph were mentioned in this question.'
      };
    }

    // Traverse relationships for matched nodes
    const relationships = [];
    const connectedNodeIds = new Set();

    for (const node of matchedNodes) {
      connectedNodeIds.add(node.id);
      const neighbors = KnowledgeGraph.getNeighbors(node.id);

      // Outgoing edges
      for (const out of neighbors.outgoing) {
        connectedNodeIds.add(out.id);
        relationships.push({
          source: node.name,
          source_type: node.node_type,
          relationship: out.relationship,
          target: out.name,
          target_type: out.node_type,
          description: `${node.name} → ${out.relationship.replace(/_/g, ' ')} → ${out.name}`
        });
      }

      // Incoming edges
      for (const inc of neighbors.incoming) {
        connectedNodeIds.add(inc.id);
        relationships.push({
          source: inc.name,
          source_type: inc.node_type,
          relationship: inc.relationship,
          target: node.name,
          target_type: node.node_type,
          description: `${inc.name} → ${inc.relationship.replace(/_/g, ' ')} → ${node.name}`
        });
      }
    }

    const subgraphNodes = graph.nodes.filter(n => connectedNodeIds.has(n.id));
    const subgraphEdges = graph.edges.filter(e => connectedNodeIds.has(e.source_node_id) && connectedNodeIds.has(e.target_node_id));

    return {
      query: queryText,
      found: true,
      matched_nodes: matchedNodes.map(n => ({ id: n.id, name: n.name, type: n.node_type })),
      relationships,
      subgraph: {
        nodes: subgraphNodes,
        edges: subgraphEdges
      }
    };
  },

  /**
   * Retrieves memories connected to a specific entity or graph node
   */
  async getConnectedMemories(patientId, entityQuery) {
    const graph = await this.getFullGraph(patientId);
    let targetNode = null;

    if (typeof entityQuery === 'number' || /^\d+$/.test(String(entityQuery))) {
      const nid = parseInt(entityQuery, 10);
      targetNode = graph.nodes.find(n => n.id === nid);
    }

    if (!targetNode && typeof entityQuery === 'string') {
      const qLower = entityQuery.toLowerCase().trim();
      targetNode = graph.nodes.find(n => n.name.toLowerCase() === qLower) ||
                   graph.nodes.find(n => n.name.toLowerCase().includes(qLower));
    }

    const entityName = targetNode ? targetNode.name : String(entityQuery);
    const entityType = targetNode ? targetNode.node_type : 'Entity';

    // 1. Gather connected event node sqlite_ids from graph edges
    const memoryIds = new Set();
    const connectedEdges = [];

    if (targetNode) {
      if (targetNode.node_type === 'Event' && targetNode.attributes?.sqlite_id) {
        memoryIds.add(targetNode.attributes.sqlite_id);
      }

      const neighbors = KnowledgeGraph.getNeighbors(targetNode.id);
      for (const out of neighbors.outgoing) {
        connectedEdges.push({ direction: 'outgoing', relationship: out.relationship, target: out.name, type: out.node_type });
        if (out.node_type === 'Event' && out.attributes?.sqlite_id) {
          memoryIds.add(out.attributes.sqlite_id);
        }
      }
      for (const inc of neighbors.incoming) {
        connectedEdges.push({ direction: 'incoming', relationship: inc.relationship, source: inc.name, type: inc.node_type });
        if (inc.node_type === 'Event' && inc.attributes?.sqlite_id) {
          memoryIds.add(inc.attributes.sqlite_id);
        }
      }
    }

    // 2. Authoritative relational lookup across patient memories
    const allMemories = Memory.findAllByPatientId(patientId);
    const matchingMemories = [];
    const lowerName = entityName.toLowerCase();

    for (const m of allMemories) {
      if (memoryIds.has(m.id)) {
        matchingMemories.push(m);
        continue;
      }

      // Check linked people array
      const people = Array.isArray(m.people_linked) ? m.people_linked : [];
      if (people.some(p => p.toLowerCase().includes(lowerName))) {
        matchingMemories.push(m);
        continue;
      }

      // Check linked objects
      const objects = Array.isArray(m.objects_linked) ? m.objects_linked : [];
      if (objects.some(o => o.toLowerCase().includes(lowerName))) {
        matchingMemories.push(m);
        continue;
      }

      // Check locations
      const locations = Array.isArray(m.locations_linked) ? m.locations_linked : [];
      if (locations.some(l => l.toLowerCase().includes(lowerName))) {
        matchingMemories.push(m);
        continue;
      }

      // Check title and description
      if (m.title.toLowerCase().includes(lowerName) || (m.description && m.description.toLowerCase().includes(lowerName))) {
        matchingMemories.push(m);
      }
    }

    return {
      entity: {
        id: targetNode ? targetNode.id : null,
        name: entityName,
        type: entityType
      },
      connected_edges: connectedEdges,
      memories_count: matchingMemories.length,
      memories: matchingMemories
    };
  },

  /**
   * Scans graph and records for duplicate entities needing caregiver review
   */
  async findDuplicates(patientId) {
    const duplicates = [];

    // 1. Check duplicate people
    const people = Person.findAllByPatientId(patientId);
    for (let i = 0; i < people.length; i++) {
      for (let j = i + 1; j < people.length; j++) {
        const p1 = people[i];
        const p2 = people[j];
        const n1 = p1.name.toLowerCase().trim();
        const n2 = p2.name.toLowerCase().trim();

        let similarity = 0;
        let reason = '';

        if (n1 === n2) {
          similarity = 1.0;
          reason = 'Exact name match';
        } else if (n1.includes(n2) || n2.includes(n1)) {
          similarity = 0.85;
          reason = 'One name is substring of the other';
        } else if (p1.relationship && p2.relationship && p1.relationship.toLowerCase() === p2.relationship.toLowerCase()) {
          const words1 = n1.split(' ');
          const words2 = n2.split(' ');
          const sharedWords = words1.filter(w => words2.includes(w));
          if (sharedWords.length > 0) {
            similarity = 0.75;
            reason = `Shared name token "${sharedWords.join(', ')}" and identical relationship "${p1.relationship}"`;
          }
        }

        if (similarity >= 0.70) {
          duplicates.push({
            entity_type: 'Person',
            item1: { id: p1.id, name: p1.name, relationship: p1.relationship, verification_status: p1.verification_status },
            item2: { id: p2.id, name: p2.name, relationship: p2.relationship, verification_status: p2.verification_status },
            similarity,
            reason
          });
        }
      }
    }

    // 2. Check duplicate objects
    const objects = TrackedObject.findAllByPatientId(patientId);
    for (let i = 0; i < objects.length; i++) {
      for (let j = i + 1; j < objects.length; j++) {
        const o1 = objects[i];
        const o2 = objects[j];
        const n1 = o1.object_name.toLowerCase().trim();
        const n2 = o2.object_name.toLowerCase().trim();

        if (n1 === n2) {
          duplicates.push({
            entity_type: 'Object',
            item1: { id: o1.id, name: o1.object_name, location: o1.current_location },
            item2: { id: o2.id, name: o2.object_name, location: o2.current_location },
            similarity: 1.0,
            reason: 'Identical tracked object name'
          });
        } else if (n1.includes(n2) || n2.includes(n1)) {
          duplicates.push({
            entity_type: 'Object',
            item1: { id: o1.id, name: o1.object_name, location: o1.current_location },
            item2: { id: o2.id, name: o2.object_name, location: o2.current_location },
            similarity: 0.85,
            reason: 'Overlapping object name'
          });
        }
      }
    }

    // 3. Check duplicate graph nodes (grouped by type and name to prevent combinatorial explosion)
    const graph = await this.getFullGraph(patientId);
    const nodes = graph.nodes;
    const nodeGroups = new Map();

    for (const node of nodes) {
      const key = `${node.node_type}:${node.name.toLowerCase().trim()}`;
      if (!nodeGroups.has(key)) nodeGroups.set(key, []);
      nodeGroups.get(key).push(node);
    }

    for (const [key, group] of nodeGroups.entries()) {
      if (group.length > 1) {
        duplicates.push({
          entity_type: `GraphNode:${group[0].node_type}`,
          item1: { id: group[0].id, name: group[0].name, type: group[0].node_type },
          item2: { id: group[1].id, name: group[1].name, type: group[1].node_type },
          similarity: 1.0,
          reason: `Multiple duplicate ${group[0].node_type} graph nodes found (${group.length} occurrences)`
        });
      }
    }

    // Sort by highest similarity first and cap at top 20 candidates
    const sortedDuplicates = duplicates
      .sort((a, b) => (b.similarity || 0) - (a.similarity || 0))
      .slice(0, 20);

    return {
      duplicates: sortedDuplicates,
      count: sortedDuplicates.length,
      patient_id: patientId
    };
  },

  /**
   * Merges duplicate entity graph nodes and re-links relationships
   */
  async mergeEntities(patientId, { primaryNodeId, duplicateNodeId }) {
    const primary = KnowledgeGraph.findNodeById(primaryNodeId);
    const duplicate = KnowledgeGraph.findNodeById(duplicateNodeId);

    if (!primary || primary.patient_id !== patientId) {
      throw new Error(`Primary node #${primaryNodeId} not found`);
    }
    if (!duplicate || duplicate.patient_id !== patientId) {
      throw new Error(`Duplicate node #${duplicateNodeId} not found`);
    }

    logger.info(`[KnowledgeGraphService] Merging duplicate node #${duplicateNodeId} (${duplicate.name}) into primary #${primaryNodeId} (${primary.name})`);

    // Reassign edges
    KnowledgeGraph.reassignEdges(duplicateNodeId, primaryNodeId);

    // Delete redundant node
    KnowledgeGraph.deleteNode(duplicateNodeId);

    return {
      success: true,
      primary_node: primary,
      merged_node_id: duplicateNodeId,
      message: `Successfully merged "${duplicate.name}" into "${primary.name}". All graph relationships preserved.`
    };
  },

  /**
   * Caregiver correction of a knowledge graph relationship edge
   */
  async correctRelationship(patientId, { edgeId, relationship, weight, metadata }) {
    const edge = KnowledgeGraph.findEdgeById(edgeId);
    if (!edge || edge.patient_id !== patientId) {
      throw new Error(`Graph relationship edge #${edgeId} not found`);
    }

    const updated = KnowledgeGraph.updateEdge(edgeId, {
      relationship,
      weight,
      metadata: {
        ...(edge.metadata || {}),
        ...(metadata || {}),
        corrected_at: new Date().toISOString()
      }
    });

    return updated;
  }
};

module.exports = KnowledgeGraphService;
