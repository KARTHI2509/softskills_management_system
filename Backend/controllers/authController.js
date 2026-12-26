/*
------------------------------------------------
File: authController.js
Purpose: Handles user authorization and profile actions.
Responsibilities: Manages user login, registration, logout, forgot-password, reset-password, and profile CRUD.
Dependencies: User, Student, Faculty, jwt utils, bcryptjs, emailService
------------------------------------------------
*/

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { SELF_REGISTER_ROLES, JWT_SECRET } = require('../config/env');
const { normalizeEmail, isValidEmail, validatePassword } = require('../utils/validators');
const User = require('../models/User');
const Student = require('../models/Student');
const Faculty = require('../models/Faculty');
const {
  generateAccessToken,
  generateRefreshToken,
  setAuthCookies,
  clearAuthCookies
} = require('../utils/jwt');
const emailService = require('../services/emailService');

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');

async function issueSession(req, res, userId) {
  const accessToken = generateAccessToken(userId);
  const refresh = generateRefreshToken();
  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent)
     VALUES ($1, $2, $3, $4)`,
    [userId, refresh.hash, refresh.expiresAt, String(req.headers['user-agent'] || '').slice(0, 250)]
  );
  const csrfToken = setAuthCookies(res, accessToken, refresh.raw);
  return { token: accessToken, csrfToken };
}

module.exports = {
  /*
  POST /api/auth/register
  Registers a new student or faculty account.
  Privileged roles (ADMIN, PLACEMENT_OFFICER) can never be self-assigned.
  */
  register: async (req, res, next) => {
    try {
      const { name, password, role, department, year, cgpa, specialization } = req.body;
      const roll_no = req.body.roll_no || req.body.rollNo || `REG${Date.now().toString().slice(-6)}`;
      const studentYear = year ?? 4;
      const studentCgpa = cgpa ?? 8.0;
      const email = normalizeEmail(req.body.email);
      const requestedRole = String(role || 'STUDENT').toUpperCase();

      if (!SELF_REGISTER_ROLES.includes(requestedRole)) {
        return res.status(403).json({
          success: false,
          message: 'This role cannot be created through public registration. Please contact an administrator.'
        });
      }
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Name is required.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ success: false, message: 'A valid email address is required.' });
      }
      const pwError = validatePassword(password);
      if (pwError) {
        return res.status(400).json({ success: false, message: pwError });
      }
      if (requestedRole === 'STUDENT' && (!roll_no || !studentYear || studentCgpa === undefined)) {
        return res.status(400).json({ success: false, message: 'Missing roll_no, year, or cgpa parameters' });
      }

      const userExists = await User.findByEmail(email);
      if (userExists) {
        return res.status(400).json({ success: false, message: 'User already exists matching this email' });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      // Create user + role profile atomically so a failed profile insert never leaves an orphan account.
      const client = await db.pool.connect();
      let newUser;
      try {
        await client.query('BEGIN');
        const userRes = await client.query(
          `INSERT INTO users (name, email, password_hash, role, department)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING user_id, name, email, phone, role, department`,
          [name.trim(), email, passwordHash, requestedRole, department || 'General']
        );
        newUser = userRes.rows[0];

        if (requestedRole === 'STUDENT') {
          await client.query(
            'INSERT INTO students (student_id, roll_no, year, cgpa) VALUES ($1, $2, $3, $4)',
            [newUser.user_id, roll_no, studentYear, studentCgpa]
          );
        } else if (requestedRole === 'FACULTY') {
          await Faculty.createFaculty(newUser.user_id, specialization || 'General', client);
        }
        await client.query('COMMIT');
      } catch (txErr) {
        await client.query('ROLLBACK');
        throw txErr;
      } finally {
        client.release();
      }

      const { token, csrfToken } = await issueSession(req, res, newUser.user_id);
      return res.status(201).json({
        success: true,
        message: 'User registered successfully',
        token,
        csrfToken,
        user: newUser
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/auth/login
  Authenticates user credentials and returns a JWT token.
  */
  login: async (req, res, next) => {
    try {
      const { password, role } = req.body;
      const email = normalizeEmail(req.body.email);

      if (!email || typeof password !== 'string' || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required.' });
      }

      const user = await User.findByEmail(email);
      // Always run a bcrypt compare so response time does not reveal whether the email exists.
      const hashToCheck = user ? user.password_hash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid';
      const match = await bcrypt.compare(password, hashToCheck);

      if (!user || !match) {
        return res.status(401).json({ success: false, message: 'Invalid credentials provided' });
      }
      if (role && user.role !== role) {
        return res.status(401).json({ success: false, message: 'Access denied. Selected role does not match account role.' });
      }

      const { token, csrfToken } = await issueSession(req, res, user.user_id);
      return res.status(200).json({
        success: true,
        token,
        csrfToken,
        user: {
          id: user.user_id,
          user_id: user.user_id,
          name: user.name,
          email: user.email,
          role: user.role,
          department: user.department
        }
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/auth/refresh
  Rotates the httpOnly refresh token and issues a fresh access token.
  */
  refresh: async (req, res, next) => {
    try {
      const rawRefresh = req.cookies?.refresh_token;
      if (!rawRefresh || typeof rawRefresh !== 'string') {
        return res.status(401).json({ success: false, message: 'Refresh token missing' });
      }
      const hash = sha256(rawRefresh);
      const found = await db.query(
        `SELECT token_id, user_id FROM refresh_tokens
         WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
        [hash]
      );
      if (found.rows.length === 0) {
        clearAuthCookies(res);
        return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
      }
      const row = found.rows[0];
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_id = $1', [
        row.token_id
      ]);
      const { token, csrfToken } = await issueSession(req, res, row.user_id);
      return res.status(200).json({ success: true, token, csrfToken });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/auth/logout
  Revokes active access & refresh tokens server-side and clears cookies.
  */
  logout: async (req, res, next) => {
    try {
      let jti = req.auth?.jti;
      let exp = req.auth?.exp;
      if (!jti) {
        const header = req.headers.authorization || '';
        const rawToken = req.cookies?.access_token
          ? String(req.cookies.access_token).trim()
          : header.startsWith('Bearer ')
            ? header.slice(7).trim()
            : '';
        if (rawToken) {
          try {
            const decoded = /** @type {import('jsonwebtoken').JwtPayload} */ (
              jwt.verify(rawToken, JWT_SECRET, { algorithms: ['HS256'] })
            );
            jti = decoded.jti;
            exp = decoded.exp;
          } catch {
            // Token already expired or invalid; continue clearing cookies and refresh token
          }
        }
      }
      if (jti) {
        const expDate = exp ? new Date(exp * 1000) : new Date(Date.now() + 3600_000);
        await db.query(
          `INSERT INTO revoked_tokens (jti, expires_at) VALUES ($1, $2) ON CONFLICT (jti) DO NOTHING`,
          [jti, expDate]
        );
      }
      if (req.cookies?.refresh_token) {
        await db.query(
          `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
          [sha256(req.cookies.refresh_token)]
        );
      }
      clearAuthCookies(res);
      return res.status(200).json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/auth/forgot-password
  Creates a single-use, expiring reset token and emails a link.
  Always returns the same response so registered emails cannot be enumerated.
  */
  forgotPassword: async (req, res, next) => {
    const genericResponse = {
      success: true,
      message: 'If that email is registered, a password reset link has been sent.'
    };
    try {
      const email = normalizeEmail(req.body.email);
      if (!isValidEmail(email)) return res.status(200).json(genericResponse);

      const user = await User.findByEmail(email);
      if (!user) return res.status(200).json(genericResponse);

      const rawToken = crypto.randomBytes(32).toString('hex');
      await db.query(
        `UPDATE users
         SET reset_token_hash = $1, reset_expires = NOW() + INTERVAL '30 minutes'
         WHERE user_id = $2`,
        [sha256(rawToken), user.user_id]
      );

      try {
        await emailService.sendForgotPasswordEmail(user.email, rawToken);
      } catch (mailErr) {
        console.error('[AUTH] Reset email dispatch failed:', mailErr.message);
      }
      return res.status(200).json(genericResponse);
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/auth/reset-password
  Validates the emailed token and sets the new password.
  */
  resetPassword: async (req, res, next) => {
    try {
      const { token, newPassword } = req.body;
      if (!token || typeof token !== 'string') {
        return res.status(400).json({ success: false, message: 'Reset token is required.' });
      }
      const pwError = validatePassword(newPassword);
      if (pwError) {
        return res.status(400).json({ success: false, message: pwError });
      }

      const found = await db.query(
        `SELECT user_id FROM users
         WHERE reset_token_hash = $1 AND reset_expires IS NOT NULL AND reset_expires > NOW()`,
        [sha256(token)]
      );
      if (found.rows.length === 0) {
        return res.status(400).json({ success: false, message: 'This reset link is invalid or has expired.' });
      }

      const newHash = await bcrypt.hash(newPassword, 12);
      await db.query(
        `UPDATE users
         SET password_hash = $1, reset_token_hash = NULL, reset_expires = NULL,
             otp_code = NULL, otp_expires = NULL
         WHERE user_id = $2`,
        [newHash, found.rows[0].user_id]
      );

      return res.status(200).json({ success: true, message: 'Password reset successfully completed' });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/auth/profile
  Fetches profile context of currently authenticated session.
  */
  getProfile: async (req, res, next) => {
    try {
      const profile = await Student.getStudentProfile(req.user.user_id);
      return res.status(200).json({ success: true, user: profile });
    } catch (error) {
      return next(error);
    }
  },

  /*
  PUT /api/auth/profile
  Updates profile info.
  */
  updateProfile: async (req, res, next) => {
    try {
      const {
        name,
        email,
        department,
        phone,
        roll_no,
        year,
        cgpa,
        tenth_pct,
        twelfth_pct,
        active_backlogs,
        batch_year
      } = req.body;

      // If email is being changed, verify uniqueness
      if (email) {
        const existingUser = await User.findByEmail(email);
        if (existingUser && existingUser.user_id !== req.user.user_id) {
          return res.status(400).json({ success: false, message: 'Email address is already in use by another account.' });
        }
      }

      // Update core user row (preserving existing name/department if omitted)
      await User.updateProfile(
        req.user.user_id,
        name ?? req.user.name,
        email ?? null,
        department ?? req.user.department,
        phone ?? null
      );

      // If student, also update student-specific academic row
      if (req.user.role === 'STUDENT') {
        await Student.updateStudentInfo(req.user.user_id, roll_no, year, cgpa, {
          tenth_pct,
          twelfth_pct,
          active_backlogs,
          batch_year
        });
      }

      const fullProfile = await Student.getStudentProfile(req.user.user_id);
      return res.status(200).json({ success: true, user: fullProfile });
    } catch (error) {
      return next(error);
    }
  },


  /*
  PUT /api/auth/change-password
  Changes authenticated user password (via current password OR email OTP verification).
  */
  changePassword: async (req, res, next) => {
    try {
      const { currentPassword, newPassword, otpCode } = req.body;
      const pwError = validatePassword(newPassword);
      if (pwError) {
        return res.status(400).json({ success: false, message: pwError });
      }

      const userId = req.user.user_id;
      const userRes = await db.query(
        'SELECT password_hash, otp_code, otp_expires FROM users WHERE user_id = $1',
        [userId]
      );
      const user = userRes.rows[0];
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      if (otpCode) {
        const supplied = Buffer.from(String(otpCode).trim());
        const stored = Buffer.from(user.otp_code || '');
        const isOtpMatch = stored.length > 0 && supplied.length === stored.length && crypto.timingSafeEqual(supplied, stored);
        const isNotExpired = user.otp_expires && new Date(user.otp_expires) > new Date();

        if (!isOtpMatch || !isNotExpired) {
          return res.status(400).json({ success: false, message: 'Invalid or expired verification OTP.' });
        }
      } else if (currentPassword) {
        const match = await bcrypt.compare(currentPassword, user.password_hash);
        if (!match) {
          return res.status(400).json({ success: false, message: 'Incorrect current password.' });
        }
      } else {
        return res.status(400).json({ success: false, message: 'Please provide either your current password or an email OTP code.' });
      }

      const newHash = await bcrypt.hash(newPassword, 12);
      await db.query(
        `UPDATE users
         SET password_hash = $1, otp_code = NULL, otp_expires = NULL,
             reset_token_hash = NULL, reset_expires = NULL
         WHERE user_id = $2`,
        [newHash, userId]
      );

      return res.status(200).json({ success: true, message: 'Password changed successfully.' });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/auth/send-otp
  Sends a one-time code to the account's REGISTERED email.
  The account email is never changed here; use the profile update for that.
  */
  sendOTP: async (req, res, next) => {
    try {
      const userId = req.user.user_id;
      const otpCode = crypto.randomInt(100000, 1000000).toString();

      const userRes = await db.query('SELECT email FROM users WHERE user_id = $1', [userId]);
      const user = userRes.rows[0];
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }

      await db.query(
        `UPDATE users
         SET otp_code = $1, otp_expires = NOW() + INTERVAL '10 minutes'
         WHERE user_id = $2`,
        [otpCode, userId]
      );

      const emailResult = await emailService.sendOTPEmail(user.email, otpCode);
      if (!emailResult.success) {
        console.error('[AUTH CONTROLLER] Email dispatch error:', emailResult.error);
        return res.status(500).json({
          success: false,
          message: emailResult.message || 'Failed to send OTP verification email. Please check SMTP configuration.'
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Verification OTP sent to your registered email.',
        email: user.email
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/auth/settings
  Pulls visual preferences and alerts toggles.
  */
  getSettings: async (req, res, next) => {
    try {
      const db = require('../config/db');
      const userId = req.user.user_id;

      let settingsRes = await db.query(
        'SELECT * FROM user_settings WHERE user_id = $1',
        [userId]
      );

      // Create default if row not found
      if (settingsRes.rows.length === 0) {
        await db.query(
          'INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
          [userId]
        );
        settingsRes = await db.query(
          'SELECT * FROM user_settings WHERE user_id = $1',
          [userId]
        );
      }

      return res.status(200).json({
        success: true,
        settings: settingsRes.rows[0]
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  PUT /api/auth/settings
  Saves visual preferences and alerts toggles.
  */
  updateSettings: async (req, res, next) => {
    try {
      const db = require('../config/db');
      const userId = req.user.user_id;
      const { 
        theme, 
        accent_color, 
        font_size, 
        email_grade, 
        weekly_summary, 
        new_messages, 
        upcoming_deadlines, 
        marketing, 
        notification_channel 
      } = req.body;

      const updateRes = await db.query(
        `UPDATE user_settings 
         SET theme = COALESCE($1, theme),
             accent_color = COALESCE($2, accent_color),
             font_size = COALESCE($3, font_size),
             email_grade = COALESCE($4, email_grade),
             weekly_summary = COALESCE($5, weekly_summary),
             new_messages = COALESCE($6, new_messages),
             upcoming_deadlines = COALESCE($7, upcoming_deadlines),
             marketing = COALESCE($8, marketing),
             notification_channel = COALESCE($9, notification_channel)
         WHERE user_id = $10
         RETURNING *`,
        [
          theme, 
          accent_color, 
          font_size, 
          email_grade, 
          weekly_summary, 
          new_messages, 
          upcoming_deadlines, 
          marketing, 
          notification_channel,
          userId
        ]
      );

      return res.status(200).json({
        success: true,
        message: 'Settings updated successfully.',
        settings: updateRes.rows[0]
      });
    } catch (error) {
      return next(error);
    }
  }
};
