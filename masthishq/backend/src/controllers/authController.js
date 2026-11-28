const bcrypt = require('bcryptjs');
const User = require('../models/User');
const PatientProfile = require('../models/PatientProfile');
const { getDatabase } = require('../config/database');
const { generateToken } = require('../utils/jwt');
const { successResponse, errorResponse } = require('../utils/response');
const { isValidEmail, validatePassword, sanitizeString } = require('../utils/validator');
const { logAudit } = require('../utils/logger');

const authController = {
  async register(req, res) {
    try {
      const { name, email, password, role = 'patient', preferred_language = 'en', emergency_contact, patient_email_to_link } = req.body;

      if (!name || !sanitizeString(name)) {
        return errorResponse(res, 'Full name is required', 400);
      }

      if (!isValidEmail(email)) {
        return errorResponse(res, 'A valid email address is required', 400);
      }

      if (!validatePassword(password)) {
        return errorResponse(res, 'Password must be at least 8 characters long', 400);
      }

      const validRole = ['patient', 'caregiver'].includes(role) ? role : 'patient';

      const existingUser = User.findByEmail(email);
      if (existingUser) {
        return errorResponse(res, 'An account with this email address already exists', 409);
      }

      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(password, salt);

      const newUser = User.create({
        name: sanitizeString(name),
        email: email.trim().toLowerCase(),
        passwordHash,
        role: validRole
      });

      let profile = null;

      if (validRole === 'patient') {
        profile = PatientProfile.create({
          userId: newUser.id,
          preferredLanguage: preferred_language,
          emergencyContact: emergency_contact ? sanitizeString(emergency_contact) : null,
          assistancePreferences: {
            preferred_level: 3,
            voice_speed: 'normal',
            high_contrast: false
          }
        });
      } else if (validRole === 'caregiver') {
        // If caregiver provided patient_email_to_link, establish connection
        if (patient_email_to_link) {
          const patientUser = User.findByEmail(patient_email_to_link);
          if (patientUser && patientUser.role === 'patient') {
            const db = getDatabase();
            db.prepare(`
              INSERT OR IGNORE INTO caregiver_patients (caregiver_id, patient_id, status)
              VALUES (?, ?, 'active')
            `).run(newUser.id, patientUser.id);
          }
        }
      }

      logAudit(newUser.id, 'USER_REGISTER', 'users', newUser.id);

      const token = generateToken({
        userId: newUser.id,
        role: newUser.role,
        email: newUser.email
      });

      return successResponse(
        res,
        {
          token,
          user: {
            id: newUser.id,
            name: newUser.name,
            email: newUser.email,
            role: newUser.role,
            created_at: newUser.created_at
          },
          profile
        },
        'Registration successful',
        201
      );
    } catch (err) {
      console.error('Registration error:', err);
      return errorResponse(res, 'Registration failed due to a server error', 500);
    }
  },

  async login(req, res) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return errorResponse(res, 'Email and password are required', 400);
      }

      const user = User.findByEmail(email);
      if (!user) {
        return errorResponse(res, 'Invalid credentials provided', 401);
      }

      const isPasswordValid = bcrypt.compareSync(password, user.password_hash);
      if (!isPasswordValid) {
        return errorResponse(res, 'Invalid credentials provided', 401);
      }

      const token = generateToken({
        userId: user.id,
        role: user.role,
        email: user.email
      });

      const profile = user.role === 'patient' ? PatientProfile.findByUserId(user.id) : null;

      let linkedPatients = [];
      if (user.role === 'caregiver') {
        const db = getDatabase();
        linkedPatients = db.prepare(`
          SELECT u.id, u.name, u.email, cp.status
          FROM caregiver_patients cp
          JOIN users u ON u.id = cp.patient_id
          WHERE cp.caregiver_id = ? AND cp.status = 'active'
        `).all(user.id);
      }

      logAudit(user.id, 'USER_LOGIN', 'users', user.id);

      return successResponse(
        res,
        {
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            created_at: user.created_at
          },
          profile,
          linked_patients: linkedPatients
        },
        'Sign-in successful'
      );
    } catch (err) {
      console.error('Login error:', err);
      return errorResponse(res, 'Login failed due to a server error', 500);
    }
  },

  async getMe(req, res) {
    try {
      const user = User.findById(req.user.id);
      if (!user) {
        return errorResponse(res, 'User not found', 404);
      }

      const profile = user.role === 'patient' ? PatientProfile.findByUserId(user.id) : null;

      let linkedPatients = [];
      if (user.role === 'caregiver') {
        const db = getDatabase();
        linkedPatients = db.prepare(`
          SELECT u.id, u.name, u.email, cp.status
          FROM caregiver_patients cp
          JOIN users u ON u.id = cp.patient_id
          WHERE cp.caregiver_id = ? AND cp.status = 'active'
        `).all(user.id);
      }

      return successResponse(res, {
        user,
        profile,
        linked_patients: linkedPatients
      });
    } catch (err) {
      console.error('getMe error:', err);
      return errorResponse(res, 'Failed to retrieve user profile', 500);
    }
  }
};

module.exports = authController;
