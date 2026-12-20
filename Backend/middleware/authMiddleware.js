const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET } = require('../config/env');

/**
 * Extracts JWT from httpOnly cookie or Authorization Bearer header.
 * Verifies signature and checks server-side token revocation (`revoked_tokens`).
 * @type {import('express').RequestHandler}
 */
const protect = async (req, res, next) => {
  let token = '';
  const header = req.headers.authorization || '';
  if (req.cookies?.access_token) {
    token = String(req.cookies.access_token).trim();
  } else if (header.startsWith('Bearer ')) {
    token = header.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }

  try {
    const decoded = /** @type {import('jsonwebtoken').JwtPayload} */ (
      jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })
    );

    if (decoded.jti) {
      const rev = await db.query('SELECT 1 FROM revoked_tokens WHERE jti = $1 LIMIT 1', [
        decoded.jti
      ]);
      if (rev.rows.length > 0) {
        return res.status(401).json({ success: false, message: 'Session has been revoked' });
      }
    }

    const userRes = await db.query(
      'SELECT user_id, name, email, role, department FROM users WHERE user_id = $1',
      [decoded.id]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
    }

    req.user = userRes.rows[0];
    req.auth = { jti: decoded.jti, exp: decoded.exp };
    return next();
  } catch (error) {
    if (error instanceof Error && (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError')) {
      return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
    }
    return next(error);
  }
};

module.exports = { protect };
