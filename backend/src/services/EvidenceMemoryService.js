const Memory = require('../models/Memory');

const VALID_STATUSES = ['unverified', 'caregiver_verified', 'evidence_supported', 'needs_review'];

const EvidenceMemoryService = {
  /**
   * Creates a memory with evidence verification rules
   * STRICT: Never automatically mark as verified.
   */
  createMemory({
    patientId,
    title,
    description,
    category,
    eventDate,
    sourceType,
    sourceReference,
    peopleLinked = [],
    objectsLinked = [],
    locationsLinked = [],
    mediaUrl = null,
    mediaType = null,
    aiExtractedNotes = null,
    authorRole = 'patient',
    authorName = 'User'
  }) {
    // Check for potential contradictions with existing verified memories
    const existing = Memory.findAllByPatientId(patientId, { category });
    let initialStatus = 'unverified';
    const correctionHistory = [];

    // Contradiction detection: Flag for review if there is an existing memory with the same title
    // but contradictory/incompatible descriptions or details
    const conflicting = existing.find(m => {
      return m.title.toLowerCase().trim() === title.toLowerCase().trim() &&
             m.description.toLowerCase().trim() !== description.toLowerCase().trim();
    });

    if (conflicting) {
      initialStatus = 'needs_review';
      correctionHistory.push({
        timestamp: new Date().toISOString(),
        author: 'EvidenceEngine',
        note: `Flagged for caregiver review: Potential contradiction detected with existing memory #${conflicting.id} ("${conflicting.title}").`
      });
    }

    return Memory.create({
      patientId,
      title: title.trim(),
      description: description.trim(),
      category,
      eventDate: eventDate || null,
      sourceType: sourceType || 'patient_report',
      sourceReference: sourceReference ? sourceReference.trim() : null,
      peopleLinked,
      objectsLinked,
      locationsLinked,
      mediaUrl,
      mediaType,
      aiExtractedNotes,
      verificationStatus: initialStatus,
      correctionHistory
    });
  },

  /**
   * Updates memory while preserving source history and corrections
   */
  updateMemory(id, patientId, updateData, user) {
    const current = Memory.findById(id, patientId);
    if (!current) {
      throw new Error('Memory record not found');
    }

    // Role-based verification enforcement:
    // Only caregivers or clinical admin can set status to 'caregiver_verified' or 'evidence_supported'
    if (updateData.verification_status && ['caregiver_verified', 'evidence_supported'].includes(updateData.verification_status)) {
      if (user.role !== 'caregiver' && user.role !== 'admin') {
        throw new Error('Only authorized caregivers or clinicians can mark memories as verified.');
      }
    }

    return Memory.update(id, patientId, updateData, user.role, user.name);
  },

  /**
   * Specifically verify or flag a memory
   */
  setVerificationStatus(id, patientId, status, note, user) {
    if (!VALID_STATUSES.includes(status)) {
      throw new Error(`Invalid status: ${status}. Must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    if (['caregiver_verified', 'evidence_supported'].includes(status) && user.role !== 'caregiver' && user.role !== 'admin') {
      throw new Error('Only authorized caregivers can verify personal memory records.');
    }

    const current = Memory.findById(id, patientId);
    if (!current) {
      throw new Error('Memory record not found');
    }

    const updatePayload = {
      verification_status: status
    };

    if (note) {
      updatePayload.source_reference = current.source_reference
        ? `${current.source_reference} • Note: ${note}`
        : note;
    }

    return Memory.update(id, patientId, updatePayload, user.role, user.name);
  }
};

module.exports = EvidenceMemoryService;
