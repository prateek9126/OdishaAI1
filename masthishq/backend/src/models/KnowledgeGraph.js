const { getDatabase } = require('../config/database');

const KnowledgeGraph = {
  // Node Operations
  createNode({ patient_id, node_type, name, attributes = {} }) {
    const db = getDatabase();
    const attrStr = typeof attributes === 'string' ? attributes : JSON.stringify(attributes);
    const stmt = db.prepare(`
      INSERT INTO graph_nodes (patient_id, node_type, name, attributes)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(patient_id, node_type, name, attrStr);
    return this.findNodeById(result.lastInsertRowid);
  },

  findNodeById(id) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM graph_nodes WHERE id = ?').get(id);
    if (!row) return null;
    return this._formatNode(row);
  },

  findNodeByName(patientId, name) {
    const db = getDatabase();
    const row = db.prepare(`
      SELECT * FROM graph_nodes 
      WHERE patient_id = ? AND LOWER(name) = LOWER(?)
    `).get(patientId, name);
    if (!row) return null;
    return this._formatNode(row);
  },

  getNodesByPatient(patientId, nodeType = null) {
    const db = getDatabase();
    let query = 'SELECT * FROM graph_nodes WHERE patient_id = ?';
    const params = [patientId];

    if (nodeType) {
      query += ' AND node_type = ?';
      params.push(nodeType);
    }

    const rows = db.prepare(query).all(...params);
    return rows.map(r => this._formatNode(r));
  },

  deleteNode(id) {
    const db = getDatabase();
    return db.prepare('DELETE FROM graph_nodes WHERE id = ?').run(id);
  },

  // Edge (Relationship) Operations
  createEdge({ patient_id, source_node_id, target_node_id, relationship, weight = 1.0, metadata = {} }) {
    const db = getDatabase();
    const metaStr = typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
    const stmt = db.prepare(`
      INSERT INTO graph_edges (patient_id, source_node_id, target_node_id, relationship, weight, metadata)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(patient_id, source_node_id, target_node_id, relationship.toUpperCase(), weight, metaStr);
    return this.findEdgeById(result.lastInsertRowid);
  },

  findEdgeById(id) {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM graph_edges WHERE id = ?').get(id);
    if (!row) return null;
    return this._formatEdge(row);
  },

  getEdgesByPatient(patientId) {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT e.*, 
             s.name as source_name, s.node_type as source_type,
             t.name as target_name, t.node_type as target_type
      FROM graph_edges e
      JOIN graph_nodes s ON e.source_node_id = s.id
      JOIN graph_nodes t ON e.target_node_id = t.id
      WHERE e.patient_id = ?
    `).all(patientId);
    return rows.map(r => this._formatEdge(r));
  },

  getNeighbors(nodeId) {
    const db = getDatabase();
    const outgoing = db.prepare(`
      SELECT e.id as edge_id, e.relationship, e.weight, n.*
      FROM graph_edges e
      JOIN graph_nodes n ON e.target_node_id = n.id
      WHERE e.source_node_id = ?
    `).all(nodeId);

    const incoming = db.prepare(`
      SELECT e.id as edge_id, e.relationship, e.weight, n.*
      FROM graph_edges e
      JOIN graph_nodes n ON e.source_node_id = n.id
      WHERE e.target_node_id = ?
    `).all(nodeId);

    return {
      outgoing: outgoing.map(r => this._formatNode(r)),
      incoming: incoming.map(r => this._formatNode(r))
    };
  },

  clearPatientGraph(patientId) {
    const db = getDatabase();
    db.prepare('DELETE FROM graph_edges WHERE patient_id = ?').run(patientId);
    db.prepare('DELETE FROM graph_nodes WHERE patient_id = ?').run(patientId);
  },

  updateEdge(id, { relationship, weight, metadata }) {
    const db = getDatabase();
    const existing = this.findEdgeById(id);
    if (!existing) return null;

    const newRel = (relationship || existing.relationship).toUpperCase();
    const newWeight = weight !== undefined ? weight : existing.weight;
    const newMeta = metadata ? (typeof metadata === 'string' ? metadata : JSON.stringify(metadata)) : JSON.stringify(existing.metadata);

    db.prepare(`
      UPDATE graph_edges
      SET relationship = ?, weight = ?, metadata = ?
      WHERE id = ?
    `).run(newRel, newWeight, newMeta, id);

    return this.findEdgeById(id);
  },

  deleteEdge(id) {
    const db = getDatabase();
    return db.prepare('DELETE FROM graph_edges WHERE id = ?').run(id);
  },

  reassignEdges(sourceNodeId, targetNodeId) {
    const db = getDatabase();
    db.prepare('UPDATE graph_edges SET source_node_id = ? WHERE source_node_id = ?').run(targetNodeId, sourceNodeId);
    db.prepare('UPDATE graph_edges SET target_node_id = ? WHERE target_node_id = ?').run(targetNodeId, sourceNodeId);
    // Remove any self-loops created by merge
    db.prepare('DELETE FROM graph_edges WHERE source_node_id = target_node_id').run();
  },

  _formatNode(row) {
    return {
      ...row,
      attributes: typeof row.attributes === 'string' ? JSON.parse(row.attributes || '{}') : row.attributes
    };
  },

  _formatEdge(row) {
    return {
      ...row,
      metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata || '{}') : row.metadata
    };
  }
};

module.exports = KnowledgeGraph;
