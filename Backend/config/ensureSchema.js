/*
------------------------------------------------
File: ensureSchema.js
Purpose: Idempotent startup migration for columns/indexes added after the first release.
Safe to run on every boot (uses IF NOT EXISTS).
------------------------------------------------
*/

const db = require('./db');

const statements = [
  `ALTER TABLE users
     ADD COLUMN IF NOT EXISTS reset_token_hash VARCHAR(64),
     ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMP WITH TIME ZONE`,
  `CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token_hash)`,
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
