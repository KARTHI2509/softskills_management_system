/*
------------------------------------------------
File: adminController.js
Purpose: Manages administrator tasks, credentials monitoring, system stats, and user accounts.
Responsibilities: Lists system users, updates user role states, toggles global flags.
Dependencies: db.js
------------------------------------------------
*/

const db = require('../config/db');

module.exports = {
  /*
  GET /api/admin/users
  Returns all registered user accounts.
  */
  listUsers: async (req, res, next) => {
    try {
      const result = await db.query(
        'SELECT user_id, user_id AS id, name, email, role, department FROM users ORDER BY created_at DESC'
      );
      return res.status(200).json({
        success: true,
        users: result.rows
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  PUT /api/admin/users/:userId/role
  Updates a user's authorization role.
  */
  updateUserRole: async (req, res, next) => {
    try {
      const { userId } = req.params;
      const { role } = req.body;

      if (!['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN'].includes(role)) {
        return res.status(400).json({ success: false, message: 'Invalid role state requested.' });
      }

      const result = await db.query(
        'UPDATE users SET role = $1 WHERE user_id = $2 RETURNING user_id AS id, name, email, role, department',
        [role, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      return res.status(200).json({
        success: true,
        message: 'User role updated successfully',
        user: result.rows[0]
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/admin/stats
  Returns system diagnostics and accounts counts.
  */
  getSystemStats: async (req, res, next) => {
    try {
      const aiService = require('../services/aiService');
      const countRes = await db.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE role = 'STUDENT')::int AS students,
          COUNT(*) FILTER (WHERE role = 'FACULTY')::int AS faculty,
          COUNT(*) FILTER (WHERE role = 'PLACEMENT_OFFICER')::int AS placement_officers,
          COUNT(*) FILTER (WHERE role = 'ADMIN')::int AS admins
        FROM users
      `);
      const row = countRes.rows[0] || {};
      const totalUsers = row.total || 0;
      const ai = aiService.getAiStatus();
      const emailConfigured = Boolean(
        process.env.EMAIL_STUB === 'true' ||
          (process.env.SMTP_USER && process.env.SMTP_PASS) ||
          process.env.BREVO_API_KEY ||
          process.env.RESEND_API_KEY
      );
      const turnConfigured = Boolean(
        process.env.TURN_URLS &&
          (process.env.TURN_SHARED_SECRET ||
            (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL))
      );

      return res.status(200).json({
        success: true,
        stats: {
          totalUsers,
          totalAccounts: totalUsers,
          students: row.students || 0,
          faculty: row.faculty || 0,
          placementOfficers: row.placement_officers || 0,
          admins: row.admins || 0,
          dbStatus: 'Connected',
          status: 'Operational',
          ai,
          emailConfigured,
          turnConfigured
        }
      });
    } catch (error) {
      return next(error);
    }
  }
};
