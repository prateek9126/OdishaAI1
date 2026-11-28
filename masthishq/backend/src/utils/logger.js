const { getDatabase } = require('../config/database');

function logAudit(userId, action, resourceType, resourceId = null) {
  try {
    const db = getDatabase();
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, resource_type, resource_id)
      VALUES (?, ?, ?, ?)
    `).run(userId || null, action, resourceType, String(resourceId || ''));
  } catch (err) {
    // Audit logging failure should not crash the primary operational flow
    console.error('Audit log error:', err.message);
  }
}

const SENSITIVE_KEY_REGEX = /(password|token|secret|authorization|api_?key|feature_vector|imagebase64|audiobase64)/i;

function sanitizeLogItem(item, depth = 0) {
  if (depth > 4) return '[Deep Object]';
  if (item === null || item === undefined) return item;

  if (typeof item === 'string') {
    // Redact base64 payloads longer than 120 chars
    if (item.startsWith('data:image') || item.startsWith('data:audio') || item.length > 300) {
      return item.slice(0, 40) + '... [Redacted Content]';
    }
    return item;
  }

  if (typeof item === 'object') {
    if (Array.isArray(item)) {
      return item.map(i => sanitizeLogItem(i, depth + 1));
    }

    const sanitized = {};
    for (const [key, val] of Object.entries(item)) {
      if (SENSITIVE_KEY_REGEX.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeLogItem(val, depth + 1);
      }
    }
    return sanitized;
  }

  return item;
}

const logger = {
  logAudit,
  info: (...args) => console.log(new Date().toISOString(), '[INFO]', ...args.map(a => sanitizeLogItem(a))),
  warn: (...args) => console.warn(new Date().toISOString(), '[WARN]', ...args.map(a => sanitizeLogItem(a))),
  error: (...args) => console.error(new Date().toISOString(), '[ERROR]', ...args.map(a => sanitizeLogItem(a)))
};

module.exports = logger;
module.exports.logAudit = logAudit;
