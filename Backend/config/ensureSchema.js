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
  `ALTER TABLE students
     ADD COLUMN IF NOT EXISTS tenth_pct NUMERIC(5,2),
     ADD COLUMN IF NOT EXISTS twelfth_pct NUMERIC(5,2),
     ADD COLUMN IF NOT EXISTS active_backlogs INT DEFAULT 0,
     ADD COLUMN IF NOT EXISTS batch_year INT DEFAULT 2026,
     ADD COLUMN IF NOT EXISTS profile_verified BOOLEAN DEFAULT FALSE,
     ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
     ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP WITH TIME ZONE`,
  `CREATE TABLE IF NOT EXISTS placement_drives (
     drive_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
     company_name VARCHAR(150) NOT NULL,
     role_title VARCHAR(150) NOT NULL,
     ctc_lpa NUMERIC(6,2) NOT NULL DEFAULT 0,
     fixed_ctc NUMERIC(6,2),
     location VARCHAR(150) DEFAULT 'Pan India',
     description TEXT DEFAULT '',
     min_cgpa NUMERIC(4,2) DEFAULT 6.0,
     max_backlogs INT DEFAULT 0,
     eligible_departments TEXT[] DEFAULT ARRAY[]::TEXT[],
     batch_year INT,
     min_readiness_score INT DEFAULT 0,
     deadline TIMESTAMP WITH TIME ZONE,
     rounds JSONB DEFAULT '["Aptitude","Coding","Technical Interview","HR Interview"]'::jsonb,
     status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'COMPLETED')),
     created_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
     created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
   )`,
  `CREATE INDEX IF NOT EXISTS idx_placement_drives_status ON placement_drives(status, deadline)`,
  `CREATE TABLE IF NOT EXISTS drive_applications (
     application_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
     drive_id UUID NOT NULL REFERENCES placement_drives(drive_id) ON DELETE CASCADE,
     student_id UUID NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
     resume_id UUID REFERENCES resumes(resume_id) ON DELETE SET NULL,
     current_round VARCHAR(100) DEFAULT 'Applied',
     status VARCHAR(20) NOT NULL DEFAULT 'APPLIED' CHECK (status IN ('APPLIED', 'SHORTLISTED', 'OFFERED', 'REJECTED', 'WITHDRAWN')),
     offered_ctc NUMERIC(6,2),
     joining_date DATE,
     notes TEXT DEFAULT '',
     created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
     UNIQUE (drive_id, student_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_drive_apps_drive ON drive_applications(drive_id)`,
  `CREATE INDEX IF NOT EXISTS idx_drive_apps_student ON drive_applications(student_id)`,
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
