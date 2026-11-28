const { errorResponse } = require('../utils/response');
const config = require('../config');

// In-memory sliding window store
const requestCounts = new Map();

// Periodic cleanup every 5 minutes (unref so it doesn't block process exit)
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of requestCounts.entries()) {
    if (now - record.startTime > config.rateLimitWindowMs) {
      requestCounts.delete(key);
    }
  }
}, 5 * 60 * 1000);

if (cleanupTimer.unref) {
  cleanupTimer.unref();
}

function rateLimiter(options = {}) {
  const windowMs = options.windowMs || config.rateLimitWindowMs;
  const max = options.max || config.rateLimitMaxRequests;
  const message = options.message || 'Too many requests from this client. Please slow down and try again later.';
  const prefix = options.prefix || 'global';

  return (req, res, next) => {
    // Skip rate limiting in automated test environment unless explicitly forced
    if (process.env.NODE_ENV === 'test' && !options.enforceInTest) {
      return next();
    }

    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const key = `${prefix}:${ip}`;
    const now = Date.now();
    const record = requestCounts.get(key);

    if (!record || (now - record.startTime > windowMs)) {
      requestCounts.set(key, {
        startTime: now,
        count: 1
      });
      return next();
    }

    record.count += 1;

    if (record.count > max) {
      return errorResponse(res, message, 429);
    }

    next();
  };
}

const authRateLimiter = (options = {}) => rateLimiter({
  windowMs: 15 * 60 * 1000,
  max: config.rateLimitAuthMax || 20,
  prefix: 'auth',
  message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
  ...options
});

const aiRateLimiter = (options = {}) => rateLimiter({
  windowMs: 60 * 1000,
  max: config.rateLimitAiMax || 40,
  prefix: 'ai',
  message: 'AI request limit reached. Please wait a moment before submitting additional questions.',
  ...options
});

function _resetRateLimits() {
  requestCounts.clear();
}

module.exports = {
  rateLimiter,
  authRateLimiter,
  aiRateLimiter,
  _resetRateLimits
};
