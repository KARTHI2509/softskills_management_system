const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/refresh'
]);

/**
 * Double-submit cookie CSRF protection for cookie-authenticated state-changing requests.
 * Requests authenticating purely with an Authorization: Bearer header (no access_token cookie)
 * are not vulnerable to CSRF and are allowed through.
 * @type {import('express').RequestHandler}
 */
function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.originalUrl.split('?')[0])) {
    return next();
  }
  const hasCookieSession = Boolean(req.cookies?.access_token);
  const hasBearerAuth =
    typeof req.headers.authorization === 'string' &&
    req.headers.authorization.startsWith('Bearer ');
  if (!hasCookieSession || hasBearerAuth) {
    return next();
  }

  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.headers['x-csrf-token'];
  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length !== headerToken.length
  ) {
    return res.status(403).json({ success: false, message: 'Invalid or missing CSRF token' });
  }

  const ok = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
  if (!ok) {
    return res.status(403).json({ success: false, message: 'CSRF token mismatch' });
  }
  return next();
}

module.exports = { csrfProtection };
