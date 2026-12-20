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

const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://softskillsmanagementsystem.vercel.app').replace(/\/+$/, '');

const DEFAULT_ORIGINS = [FRONTEND_URL, 'http://localhost:5173', 'http://localhost:3000'];
const CORS_ORIGINS = (process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : DEFAULT_ORIGINS);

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
  SELF_REGISTER_ROLES
};
