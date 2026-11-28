const User = require('../models/User');
const PatientProfile = require('../models/PatientProfile');
const { getDatabase } = require('../config/database');
const { successResponse, errorResponse } = require('../utils/response');
const { logAudit } = require('../utils/logger');

const settingsController = {
  async getSettings(req, res) {
    try {
      const user = User.findById(req.user.id);
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      const profile = user.role === 'patient' ? PatientProfile.findByUserId(user.id) : null;

      return successResponse(res, {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          created_at: user.created_at
        },
        profile
      });
    } catch (err) {
      console.error('getSettings error:', err);
      return errorResponse(res, 'Failed to fetch user settings', 500);
    }
  },

  async updateSettings(req, res) {
    try {
      const { name, preferred_language, assistance_preferences, emergency_contact, attending_physician, date_of_birth } = req.body;

      if (name && req.user.role === 'patient') {
        const db = getDatabase();
        db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), req.user.id);
      }

      let updatedProfile = null;
      if (req.user.role === 'patient') {
        updatedProfile = PatientProfile.update(req.user.id, {
          preferredLanguage: preferred_language,
          assistancePreferences: assistance_preferences,
          emergencyContact: emergency_contact,
          attendingPhysician: attending_physician,
          dateOfBirth: date_of_birth
        });
      }

      logAudit(req.user.id, 'UPDATE_SETTINGS', 'settings', req.user.id);

      const refreshedUser = User.findById(req.user.id);

      return successResponse(res, {
        user: refreshedUser,
        profile: updatedProfile
      }, 'Settings saved successfully');
    } catch (err) {
      console.error('updateSettings error:', err);
      return errorResponse(res, 'Failed to update settings', 500);
    }
  },

  /**
   * Account & Data Deletion Mechanism (Section 7 Compliance)
   */
  async deleteAccountAndData(req, res) {
    try {
      const userId = req.user.id;
      const db = getDatabase();

      logAudit(userId, 'DELETE_ACCOUNT_REQUESTED', 'users', userId);

      // Clean up physical media files on disk for this patient
      try {
        const FileStorageService = require('../services/FileStorageService');
        FileStorageService.deletePatientFiles(userId);
      } catch (e) {
        // Safe to continue
      }

      // Cascading deletion handles related profile, memories, people, objects, etc.
      User.delete(userId);

      return successResponse(res, null, 'Account and all associated personal memory records permanently deleted');
    } catch (err) {
      console.error('deleteAccountAndData error:', err);
      return errorResponse(res, 'Failed to process account deletion', 500);
    }
  },

  /**
   * Caregiver Permissions & Access Management (Section 3 Security)
   */
  async getCaregivers(req, res) {
    try {
      const db = getDatabase();
      const patientId = req.user.id;

      const caregivers = db.prepare(`
        SELECT u.id, u.name, u.email, cp.status, cp.created_at
        FROM caregiver_patients cp
        JOIN users u ON cp.caregiver_id = u.id
        WHERE cp.patient_id = ?
        ORDER BY cp.created_at DESC
      `).all(patientId);

      return successResponse(res, caregivers, 'Authorized caregivers retrieved');
    } catch (err) {
      console.error('getCaregivers error:', err);
      return errorResponse(res, 'Failed to fetch caregiver permissions', 500);
    }
  },

  async authorizeCaregiver(req, res) {
    try {
      const { caregiver_email } = req.body;
      if (!caregiver_email || typeof caregiver_email !== 'string') {
        return errorResponse(res, 'Caregiver email address is required', 400);
      }

      const emailClean = caregiver_email.trim().toLowerCase();
      const caregiver = User.findByEmail(emailClean);

      if (!caregiver) {
        return errorResponse(res, 'No registered account found with that email address.', 404);
      }

      if (caregiver.role !== 'caregiver') {
        return errorResponse(res, 'The specified account is not registered as a caregiver.', 400);
      }

      if (caregiver.id === req.user.id) {
        return errorResponse(res, 'You cannot link your own account as a caregiver.', 400);
      }

      const db = getDatabase();
      db.prepare(`
        INSERT INTO caregiver_patients (caregiver_id, patient_id, status)
        VALUES (?, ?, 'active')
        ON CONFLICT(caregiver_id, patient_id) DO UPDATE SET status = 'active'
      `).run(caregiver.id, req.user.id);

      logAudit(req.user.id, 'AUTHORIZE_CAREGIVER', 'caregiver_patients', caregiver.id);

      return successResponse(res, {
        id: caregiver.id,
        name: caregiver.name,
        email: caregiver.email,
        status: 'active'
      }, `Caregiver ${caregiver.name} authorized to view your memory space`, 201);
    } catch (err) {
      console.error('authorizeCaregiver error:', err);
      return errorResponse(res, 'Failed to authorize caregiver', 500);
    }
  },

  async revokeCaregiver(req, res) {
    try {
      const caregiverId = parseInt(req.params.id, 10);
      const db = getDatabase();

      const result = db.prepare(`
        DELETE FROM caregiver_patients
        WHERE caregiver_id = ? AND patient_id = ?
      `).run(caregiverId, req.user.id);

      if (result.changes === 0) {
        return errorResponse(res, 'Caregiver authorization not found or already revoked.', 404);
      }

      logAudit(req.user.id, 'REVOKE_CAREGIVER', 'caregiver_patients', caregiverId);

      return successResponse(res, null, 'Caregiver access authorization revoked successfully');
    } catch (err) {
      console.error('revokeCaregiver error:', err);
      return errorResponse(res, 'Failed to revoke caregiver access', 500);
    }
  }
};

module.exports = settingsController;
