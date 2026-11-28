const Memory = require('../models/Memory');
const MemoryConflict = require('../models/MemoryConflict');
const AuditLog = require('../models/AuditLog');
const UncertaintyRecord = require('../models/UncertaintyRecord');
const logger = require('../utils/logger');

const MemoryConflictResolutionService = {
  /**
   * Scans a patient's memories to detect duplicate records
   */
  async detectDuplicateMemories(patientId) {
    const memories = Memory.findAllByPatientId(patientId);
    const duplicates = [];

    for (let i = 0; i < memories.length; i++) {
      for (let j = i + 1; j < memories.length; j++) {
        const memA = memories[i];
        const memB = memories[j];

        const titleA = (memA.title || '').trim().toLowerCase();
        const titleB = (memB.title || '').trim().toLowerCase();

        // Exact or very high title match
        const exactTitleMatch = titleA.length > 3 && titleA === titleB;
        const sameEventDate = memA.event_date && memB.event_date && memA.event_date === memB.event_date;

        if (exactTitleMatch) {
          duplicates.push({
            type: 'duplicate_title',
            similarity: sameEventDate ? 1.0 : 0.85,
            primary_memory: memA,
            duplicate_memory: memB,
            reason: sameEventDate
              ? `Identical title ("${memA.title}") and identical event date (${memA.event_date}).`
              : `Identical title ("${memA.title}") with different or missing dates.`
          });
        }
      }
    }

    return duplicates;
  },

  /**
   * Detects conflicting events (e.g. same event name/theme but contradictory dates)
   */
  async detectConflictingEvents(patientId) {
    const memories = Memory.findAllByPatientId(patientId);
    const conflicts = [];

    // Group by normalized title
    const grouped = {};
    for (const mem of memories) {
      const normTitle = (mem.title || '').trim().toLowerCase();
      if (!normTitle) continue;
      if (!grouped[normTitle]) grouped[normTitle] = [];
      grouped[normTitle].push(mem);
    }

    for (const [title, group] of Object.entries(grouped)) {
      if (group.length > 1) {
        const dates = [...new Set(group.map(m => m.event_date).filter(Boolean))];
        if (dates.length > 1) {
          // Conflicting dates for same event title
          const primary = group.find(m => m.verification_status === 'caregiver_verified') || group[0];
          const contradictory = group.find(m => m.id !== primary.id) || group[1];

          conflicts.push({
            title: primary.title,
            conflict_type: 'conflicting_dates',
            primary_memory: primary,
            conflicting_memory: contradictory,
            dates_found: dates,
            recommendation: `I found different dates for this event (${dates.join(' vs ')}). Please ask your caregiver to verify the correct date.`,
            status: 'needs_review'
          });

          // Ensure recorded in memory_conflicts table
          try {
            const existing = MemoryConflict.findByPatientId(patientId, 'pending').find(
              c => c.memory_id_a === primary.id && c.memory_id_b === contradictory.id
            );
            if (!existing) {
              MemoryConflict.create({
                patientId,
                memoryIdA: primary.id,
                memoryIdB: contradictory.id,
                conflictType: 'conflicting_dates',
                description: `Event "${primary.title}" has conflicting recorded dates: ${dates.join(' vs ')}.`
              });
            }
          } catch (e) {
            // Ignore if constraint error
          }
        }
      }
    }

    return conflicts;
  },

  /**
   * Computes objective source reliability score for a memory
   */
  getSourceReliability(memory) {
    if (!memory) return { score: 0.0, grade: 'UNKNOWN', description: 'No memory provided' };

    const src = (memory.source_type || '').toLowerCase();
    const ver = (memory.verification_status || '').toLowerCase();

    let baseScore = 0.50;
    let category = 'Moderate';

    if (ver === 'caregiver_verified') {
      baseScore = 0.95;
      category = 'Caregiver Verified (High Reliability)';
    } else if (ver === 'evidence_supported') {
      baseScore = 0.85;
      category = 'Evidence Supported (High Reliability)';
    } else if (ver === 'unverified') {
      baseScore = 0.30;
      category = 'Unverified (Provisional)';
    } else if (ver === 'needs_review') {
      baseScore = 0.40;
      category = 'Under Caregiver Review (Provisional)';
    } else if (src === 'physician_prescription' || src === 'clinical_notes') {
      baseScore = 0.98;
      category = 'Clinical Documentation (Very High Reliability)';
    } else if (src === 'family_record' || src === 'archival_scan') {
      baseScore = 0.80;
      category = 'Family Archive (Reliable)';
    } else if (src === 'patient_journal' || src === 'patient_voice_note' || src === 'patient_report') {
      baseScore = 0.65;
      category = 'Patient Self-Report (Subjective)';
    }

    return {
      score: baseScore,
      grade: baseScore >= 0.85 ? 'HIGH' : (baseScore >= 0.60 ? 'MODERATE' : 'LOW'),
      description: category,
      verification_status: ver,
      source_type: src
    };
  },

  /**
   * Retrieves complete verification and edit audit history for a memory
   */
  async getVerificationAuditHistory(patientId, memoryId) {
    const memory = Memory.findById(memoryId, patientId);
    if (!memory) return null;

    let correctionHistory = [];
    if (typeof memory.correction_history === 'string') {
      try { correctionHistory = JSON.parse(memory.correction_history); } catch (e) {}
    } else if (Array.isArray(memory.correction_history)) {
      correctionHistory = memory.correction_history;
    }

    // Query system audit logs
    const auditLogs = AuditLog.findByResource('memory', memoryId);

    return {
      memory_id: memory.id,
      title: memory.title,
      current_status: memory.verification_status,
      source_type: memory.source_type,
      source_reference: memory.source_reference,
      reliability: this.getSourceReliability(memory),
      correction_history: correctionHistory,
      audit_events: auditLogs.map(l => ({
        id: l.id,
        action: l.action,
        timestamp: l.created_at,
        user_id: l.user_id,
        user_name: l.user_name || 'Caregiver/System'
      }))
    };
  },

  /**
   * Detects missing evidence in personal memories (e.g. missing dates, participants, photos)
   */
  async detectMissingEvidence(patientId) {
    const memories = Memory.findAllByPatientId(patientId);
    const gaps = [];

    for (const mem of memories) {
      const missing = [];
      if (!mem.event_date && mem.category !== 'Routine') missing.push('event_date');
      if (!mem.media_url && ['Events', 'Family'].includes(mem.category)) missing.push('photograph');

      let people = [];
      try {
        people = typeof mem.people_linked === 'string' ? JSON.parse(mem.people_linked) : (mem.people_linked || []);
      } catch (e) {}

      if (people.length === 0 && mem.category === 'Family') missing.push('linked_people');

      if (missing.length > 0) {
        gaps.push({
          memory_id: mem.id,
          title: mem.title,
          category: mem.category,
          verification_status: mem.verification_status,
          missing_fields: missing,
          recommendation: `Consider asking caregiver to supply ${missing.join(', ')} for "${mem.title}".`
        });
      }
    }

    return gaps;
  },

  /**
   * Resolves a detected conflict with caregiver audit trail
   * STRICT: Never automatically overwrite verified memories without explicit caregiver authorization.
   */
  async resolveConflict(patientId, conflictId, { action = 'verify_primary', resolutionNotes = '', caregiverUser }) {
    const conflict = MemoryConflict.findById(conflictId, patientId);
    if (!conflict) throw new Error('Conflict record not found');

    if (!caregiverUser || caregiverUser.role !== 'caregiver') {
      throw new Error('Only authorized caregivers can resolve memory conflicts.');
    }

    if (action === 'verify_primary') {
      // Primary memory kept verified, conflicting memory flagged as unverified/reviewed
      if (conflict.memory_id_b) {
        Memory.update(conflict.memory_id_b, patientId, {
          verification_status: 'unverified'
        }, caregiverUser.role, caregiverUser.name);
      }
    } else if (action === 'verify_secondary') {
      // Secondary memory verified, primary flagged
      if (conflict.memory_id_b) {
        Memory.update(conflict.memory_id_b, patientId, {
          verification_status: 'caregiver_verified'
        }, caregiverUser.role, caregiverUser.name);
      }
      Memory.update(conflict.memory_id_a, patientId, {
        verification_status: 'needs_review'
      }, caregiverUser.role, caregiverUser.name);
    }

    return MemoryConflict.resolve(conflictId, patientId, {
      resolutionNotes: resolutionNotes || `Resolved via action: ${action}`,
      resolvedBy: caregiverUser.id
    });
  }
};

module.exports = MemoryConflictResolutionService;
