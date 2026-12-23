/*
------------------------------------------------
File: ensureSchema.js
Purpose: Idempotent startup migration for columns/indexes added after the first release.
Safe to run on every boot (uses IF NOT EXISTS).
------------------------------------------------
*/

const db = require('./db');

const statements = [
  `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`,
  `ALTER TABLE users
     ADD COLUMN IF NOT EXISTS reset_token_hash VARCHAR(64),
     ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMP WITH TIME ZONE`,
  `CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token_hash)`,
  `CREATE TABLE IF NOT EXISTS refresh_tokens (
     token_id    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
     user_id     UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
     token_hash  VARCHAR(64) UNIQUE NOT NULL,
     expires_at  TIMESTAMP WITH TIME ZONE NOT NULL,
     revoked_at  TIMESTAMP WITH TIME ZONE,
     user_agent  VARCHAR(255),
     created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens(token_hash)`,
  `CREATE TABLE IF NOT EXISTS revoked_tokens (
     jti         VARCHAR(64) PRIMARY KEY,
     expires_at  TIMESTAMP WITH TIME ZONE NOT NULL,
     revoked_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_webrtc_signals_session ON webrtc_signals(session_id, receiver_id)`
];

const ensureSchema = async () => {
  for (const sql of statements) {
    try {
      await db.query(sql);
    } catch (err) {
      // webrtc_signals may not exist on a brand-new database that has not run schema_v4 yet.
      console.warn(`[SCHEMA] Skipped statement: ${err.message}`);
    }
  }
  // Housekeeping: drop signals left behind by abandoned calls.
  try {
    await db.query(`DELETE FROM webrtc_signals WHERE created_at < NOW() - INTERVAL '1 day'`);
  } catch (_) { /* table may not exist yet */ }
};

module.exports = { ensureSchema };
