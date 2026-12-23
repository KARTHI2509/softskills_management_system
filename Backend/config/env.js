/*
------------------------------------------------
File: env.js
Purpose: Central, validated environment configuration.
Responsibilities: Loads .env, refuses to run in production with an unsafe JWT secret,
and exposes typed settings used across the backend.
------------------------------------------------
*/

const crypto = require('crypto');
require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

const INSECURE_SECRETS = new Set(['supersecrettokenkeyhere', 'secret', 'changeme', '']);

let jwtSecret = (process.env.JWT_SECRET || '').trim();
if (INSECURE_SECRETS.has(jwtSecret) || jwtSecret.length < 16) {
  if (isProd) {
    throw new Error(
      'JWT_SECRET is missing or too weak. Set a random value of 32+ characters in the environment before starting in production.'
    );
  }
  // Development only: random per-process secret (tokens reset when the server restarts).
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[ENV] JWT_SECRET not set - using a temporary random secret for this dev session.');
}

const normalizeOrigin = (value) =>
  String(value || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\/+$/, '');

const FRONTEND_URL = normalizeOrigin(
  process.env.FRONTEND_URL || 'https://softskillsmanagementsystem.vercel.app'
);

const DEFAULT_ORIGINS = [
  FRONTEND_URL,
  'https://softskillsmanagementsystem.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000'
].map(normalizeOrigin);

const configuredOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(normalizeOrigin).filter(Boolean)
  : [];

const CORS_ORIGINS = Array.from(new Set([...DEFAULT_ORIGINS, ...configuredOrigins]));

const PROJECT_VERCEL_PREVIEW_RE = /^https:\/\/softskills[-]?management[-]?system(-[a-z0-9-]+)?\.vercel\.app$/i;

/**
 * Checks whether an incoming request Origin header is permitted for CORS and Socket.IO.
 * Allows missing origins (curl, server-to-server), normalized allowlisted origins, and
 * Vercel preview deployments belonging specifically to this project.
 * @param {string | undefined} origin
 */
const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  return CORS_ORIGINS.includes(normalized) || PROJECT_VERCEL_PREVIEW_RE.test(normalized);
};

// Roles a visitor may pick for themselves on the public sign-up form.
// ADMIN and PLACEMENT_OFFICER must always be granted by an existing admin.
const SELF_REGISTER_ROLES = (process.env.SELF_REGISTER_ROLES || 'STUDENT,FACULTY')
  .split(',')
  .map((s) => s.trim().toUpperCase())
  .filter((r) => ['STUDENT', 'FACULTY'].includes(r));

module.exports = {
  NODE_ENV,
  isProd,
  JWT_SECRET: jwtSecret,
  FRONTEND_URL,
  CORS_ORIGINS,
  isAllowedOrigin,
  SELF_REGISTER_ROLES
};
