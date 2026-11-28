const { verifyToken } = require('../utils/jwt');
const { errorResponse } = require('../utils/response');
const { getDatabase } = require('../config/database');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(res, 'Authentication token required', 401);
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);

  if (!decoded || !decoded.userId) {
    return errorResponse(res, 'Invalid or expired authentication token', 401);
  }

  const db = getDatabase();
  const user = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(decoded.userId);

  if (!user) {
    return errorResponse(res, 'User session not found', 401);
  }

  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 'Unauthenticated', 401);
    }

    if (!roles.includes(req.user.role)) {
      return errorResponse(res, `Access denied: requires ${roles.join(' or ')} role`, 403);
    }

    next();
  };
}

/**
 * Resolves and strictly authorizes target patient for requests.
 * - For patient users: target is strictly their own user ID.
 * - For caregiver users: target must have an explicit active link in caregiver_patients table.
 */
function resolveTargetPatient(req, res, next) {
  const db = getDatabase();

  if (req.user.role === 'patient') {
    req.targetPatientId = req.user.id;
    return next();
  }

  if (req.user.role === 'caregiver') {
    // Check if patient_id was specified in query, body, or header
    let requestedPatientId = req.query.patient_id || req.body.patient_id || req.headers['x-patient-id'];

    if (requestedPatientId) {
      requestedPatientId = parseInt(requestedPatientId, 10);
      const link = db.prepare(`
        SELECT id FROM caregiver_patients
        WHERE caregiver_id = ? AND patient_id = ? AND status = 'active'
      `).get(req.user.id, requestedPatientId);

      if (!link) {
        return errorResponse(
          res,
          'Unauthorized: You do not have authorization to access this patient\'s records.',
          403
        );
      }

      req.targetPatientId = requestedPatientId;
      return next();
    }

    // If not explicitly provided, find linked patients for this caregiver
    const links = db.prepare(`
      SELECT patient_id FROM caregiver_patients
      WHERE caregiver_id = ? AND status = 'active'
    `).all(req.user.id);

    if (links.length === 0) {
      return errorResponse(
        res,
        'No active patient profile is currently linked to your caregiver account.',
        403
      );
    }

    // Default to first linked patient
    req.targetPatientId = links[0].patient_id;
    return next();
  }

  if (req.user.role === 'admin') {
    req.targetPatientId = req.query.patient_id ? parseInt(req.query.patient_id, 10) : req.user.id;
    return next();
  }

  return errorResponse(res, 'Role not authorized for patient record access', 403);
}

module.exports = {
  authenticate,
  requireRole,
  resolveTargetPatient
};
