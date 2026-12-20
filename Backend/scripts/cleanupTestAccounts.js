/*
 * Removes default test accounts (@test.local) and their cascaded test data.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const db = require('../config/db');

async function cleanup() {
  const res = await db.query(`DELETE FROM users WHERE email LIKE '%@test.local' RETURNING email`);
  console.log(`[CLEANUP] Removed ${res.rowCount} test user(s):`, res.rows.map((r) => r.email));
}

if (require.main === module) {
  cleanup()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[CLEANUP] Failed:', err.message);
      process.exit(1);
    });
}

module.exports = { cleanup };
