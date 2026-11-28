const User = require('../models/User');
const PatientProfile = require('../models/PatientProfile');
const Memory = require('../models/Memory');
const Reminder = require('../models/Reminder');
const Routine = require('../models/Routine');
const SmartReminder = require('../models/SmartReminder');
const CaregiverContribution = require('../models/CaregiverContribution');
const AuditLog = require('../models/AuditLog');
const CognitiveProfilingService = require('../services/CognitiveProfilingService');
const PersonalizedLearningService = require('../services/PersonalizedLearningService');
const CaregiverInsightsService = require('../services/CaregiverInsightsService');
const { getDatabase } = require('../config/database');
const { successResponse, errorResponse } = require('../utils/response');

const caregiverController = {
  async getDashboard(req, res) {
    try {
      const patientId = req.targetPatientId;
      const patientUser = User.findById(patientId);
      const profile = PatientProfile.findByUserId(patientId);

      if (!patientUser) {
        return errorResponse(res, 'Linked patient profile not found', 404);
      }

      // 1. Pending memory verifications
      const allMemories = Memory.findAllByPatientId(patientId);
      const pendingMemories = allMemories.filter(m => m.verification_status === 'unverified' || m.verification_status === 'needs_review');

      // 2. Cognitive difficulty profiling patterns (7 days)
      const profiling = CognitiveProfilingService.getProfileSummary(patientId, 7);
      const patterns = PersonalizedLearningService.getAssistancePatterns(patientId);

      // 3. Reminders schedule & Routines
      const reminders = Reminder.findAllByPatientId(patientId);
      const routines = Routine.findAllByPatientId(patientId);
      const smartReminders = SmartReminder.findAllByPatientId(patientId, { status: 'pending' });

      return successResponse(res, {
        patient: {
          id: patientUser.id,
          name: patientUser.name,
          email: patientUser.email,
          profile
        },
        pending_verifications: pendingMemories,
        pending_count: pendingMemories.length,
        assistance_patterns: profiling.patterns,
        personalized_insights: patterns.insights,
        recommended_level: patterns.recommended_assistance_level,
        total_inquiries_7d: profiling.total_recorded_events,
        reminders_schedule: reminders,
        routines,
        smart_reminders: smartReminders,
        clinical_disclaimer: 'Observational query pattern logs for caregiver oversight. No clinical diagnosis or speculative medical score.'
      });
    } catch (err) {
      console.error('getCaregiverDashboard error:', err);
      return errorResponse(res, 'Failed to fetch caregiver dashboard', 500);
    }
  },

  async getPatientDetails(req, res) {
    try {
      const requestedId = parseInt(req.params.id, 10);
      const db = getDatabase();

      // Enforce caregiver authorization
      const link = db.prepare(`
        SELECT id FROM caregiver_patients
        WHERE caregiver_id = ? AND patient_id = ? AND status = 'active'
      `).get(req.user.id, requestedId);

      if (!link && req.user.role !== 'admin') {
        return errorResponse(res, 'Unauthorized: You are not authorized to view this patient profile.', 403);
      }

      const patientUser = User.findById(requestedId);
      if (!patientUser) {
        return errorResponse(res, 'Patient not found', 404);
      }

      const profile = PatientProfile.findByUserId(requestedId);
      return successResponse(res, {
        patient: patientUser,
        profile
      });
    } catch (err) {
      console.error('getPatientDetails error:', err);
      return errorResponse(res, 'Failed to fetch patient details', 500);
    }
  },

  async getActivity(req, res) {
    try {
      const patientId = req.targetPatientId;
      const profiling = CognitiveProfilingService.getProfileSummary(patientId, 14);

      return successResponse(res, {
        patient_id: patientId,
        recent_events: profiling.recent_assistance_events,
        caregiver_feedback: profiling.caregiver_feedback
      });
    } catch (err) {
      console.error('getCaregiverActivity error:', err);
      return errorResponse(res, 'Failed to fetch caregiver activity log', 500);
    }
  },

  async getContributions(req, res) {
    try {
      const patientId = req.targetPatientId;
      const limit = parseInt(req.query.limit, 10) || 50;
      const contributions = CaregiverContribution.findAllByPatientId(patientId, limit);
      return successResponse(res, contributions, 'Caregiver contributions retrieved');
    } catch (err) {
      console.error('getContributions error:', err);
      return errorResponse(res, 'Failed to fetch contributions', 500);
    }
  },

  async getVerificationQueue(req, res) {
    try {
      const patientId = req.targetPatientId;
      const allMemories = Memory.findAllByPatientId(patientId);
      const queue = allMemories.filter(m => m.verification_status === 'unverified' || m.verification_status === 'needs_review');

      return successResponse(res, {
        queue,
        count: queue.length
      }, 'Verification queue retrieved');
    } catch (err) {
      console.error('getVerificationQueue error:', err);
      return errorResponse(res, 'Failed to fetch verification queue', 500);
    }
  },

  async managePermissions(req, res) {
    try {
      const { patient_id, caregiver_email, status = 'active' } = req.body;
      const db = getDatabase();

      if (!patient_id) {
        return errorResponse(res, 'Patient ID is required', 400);
      }

      let caregiverUser = null;
      if (caregiver_email) {
        caregiverUser = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(caregiver_email);
        if (!caregiverUser) {
          return errorResponse(res, `No account found with email: ${caregiver_email}`, 404);
        }
      } else {
        caregiverUser = req.user;
      }

      db.prepare(`
        INSERT INTO caregiver_patients (caregiver_id, patient_id, status)
        VALUES (?, ?, ?)
        ON CONFLICT(caregiver_id, patient_id) DO UPDATE SET status = excluded.status
      `).run(caregiverUser.id, patient_id, status);

      AuditLog.log({
        userId: req.user.id,
        action: `PERMISSION_${status.toUpperCase()}`,
        resourceType: 'caregiver_permission',
        resourceId: `patient_${patient_id}_caregiver_${caregiverUser.id}`
      });

      return successResponse(res, {
        caregiver_id: caregiverUser.id,
        patient_id,
        status
      }, `Caregiver authorization ${status} successfully`);
    } catch (err) {
      console.error('managePermissions error:', err);
      return errorResponse(res, 'Failed to update caregiver permissions', 500);
    }
  },

  async getAuditHistory(req, res) {
    try {
      const patientId = req.targetPatientId;
      const db = getDatabase();
      const limit = parseInt(req.query.limit, 10) || 50;

      const logs = db.prepare(`
        SELECT al.*, u.name as user_name, u.role as user_role
        FROM audit_logs al
        LEFT JOIN users u ON al.user_id = u.id
        ORDER BY al.created_at DESC
        LIMIT ?
      `).all(limit);

      return successResponse(res, logs, 'Audit history retrieved');
    } catch (err) {
      console.error('getAuditHistory error:', err);
      return errorResponse(res, 'Failed to fetch audit history', 500);
    }
  },

  async getInsights(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const insights = await CaregiverInsightsService.getCaregiverInsights(patientId);
      return successResponse(res, insights, 'Caregiver operational insights retrieved');
    } catch (err) {
      console.error('getCaregiverInsights error:', err);
      return errorResponse(res, 'Failed to fetch caregiver insights', 500);
    }
  }
};

module.exports = caregiverController;
