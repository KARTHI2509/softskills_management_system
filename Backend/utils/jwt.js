const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { JWT_SECRET, isProd } = require('../config/env');

const ACCESS_TTL = '30m';
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Generates a short-lived signed JWT access token with a unique `jti` for revocation.
 * @param {string} id
 */
function generateAccessToken(id) {
  const jti = crypto.randomUUID();
  return jwt.sign({ id, jti }, JWT_SECRET, { expiresIn: ACCESS_TTL });
}

/**
 * Generates a cryptographically random opaque refresh token and its SHA-256 hash.
 */
function generateRefreshToken() {
  const raw = crypto.randomBytes(48).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  return { raw, hash, expiresAt };
}

/**
 * Sets httpOnly access & refresh cookies plus a readable CSRF token cookie.
 * Returns the CSRF token so cross-origin frontends (where document.cookie cannot
 * read cookies from the API domain) can echo it via X-CSRF-Token.
 * @param {import('express').Response} res
 * @param {string} accessToken
 * @param {string} refreshToken
 * @returns {string}
 */
function setAuthCookies(res, accessToken, refreshToken) {
  const common = {
    httpOnly: true,
    secure: isProd,
    sameSite: /** @type {'none' | 'lax'} */ (isProd ? 'none' : 'lax')
  };
  res.cookie('access_token', accessToken, {
    ...common,
    maxAge: 30 * 60 * 1000,
    path: '/'
  });
  res.cookie('refresh_token', refreshToken, {
    ...common,
    maxAge: REFRESH_TTL_MS,
    path: '/api/auth'
  });
  const csrfToken = crypto.randomBytes(24).toString('hex');
  res.cookie('csrf_token', csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: /** @type {'none' | 'lax'} */ (isProd ? 'none' : 'lax'),
    maxAge: REFRESH_TTL_MS,
    path: '/'
  });
  return csrfToken;
}

/**
 * Clears all auth and CSRF cookies.
 * @param {import('express').Response} res
 */
function clearAuthCookies(res) {
  const common = {
    secure: isProd,
    sameSite: /** @type {'none' | 'lax'} */ (isProd ? 'none' : 'lax')
  };
  res.clearCookie('access_token', { ...common, httpOnly: true, path: '/' });
  res.clearCookie('refresh_token', { ...common, httpOnly: true, path: '/api/auth' });
  res.clearCookie('csrf_token', { ...common, httpOnly: false, path: '/' });
}

module.exports = {
  generateToken: generateAccessToken,
  generateAccessToken,
  generateRefreshToken,
  setAuthCookies,
  clearAuthCookies
};
