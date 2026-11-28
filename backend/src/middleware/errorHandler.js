const { errorResponse } = require('../utils/response');

function errorHandler(err, req, res, next) {
  const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

  if (isDev) {
    console.error('Server error [DEV]:', {
      message: err.message,
      path: req.originalUrl,
      method: req.method,
      stack: err.stack
    });
  } else {
    // In production, log without leaking sensitive payload data
    console.error('Server error [PROD]:', {
      name: err.name,
      path: req.originalUrl,
      method: req.method,
      statusCode: err.statusCode || 500
    });
  }

  if (err.name === 'SyntaxError' && err.status === 400 && 'body' in err) {
    return errorResponse(res, 'Malformed JSON payload in request', 400);
  }

  const statusCode = err.statusCode || 500;
  // Shield internal error details in production
  const message = (err.isOperational || isDev)
    ? err.message
    : 'An unexpected internal error occurred. Please try again later.';

  return errorResponse(res, message, statusCode);
}

module.exports = {
  errorHandler
};
