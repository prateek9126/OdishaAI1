/**
 * Input Validation & Sanitization Helpers
 */

function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email.trim());
}

function sanitizeString(str, maxLength = 1000) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLength);
}

function validatePassword(password) {
  if (typeof password !== 'string') return false;
  return password.length >= 8;
}

module.exports = {
  isValidEmail,
  sanitizeString,
  validatePassword
};
