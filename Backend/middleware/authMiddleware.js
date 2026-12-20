/*
------------------------------------------------
File: authMiddleware.js
Purpose: Protects routes using JWT verification.
Responsibilities: Validates Bearer tokens and binds user claims to req.user.
Dependencies: jsonwebtoken, config/env, db.js
------------------------------------------------
*/

const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET } = require('../config/env');

/*
Auth middleware handler.
Validates the authorization header token and loads the user from the database.
*/
const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }

  const token = header.slice(7).trim();
  try {
    const decoded = /** @type {import('jsonwebtoken').JwtPayload} */ (
      jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })
    );

    const userRes = await db.query(
      'SELECT user_id, name, email, role, department FROM users WHERE user_id = $1',
      [decoded.id]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
    }

    req.user = userRes.rows[0];
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
    }
    // Database or other server-side failure: do not report it as a bad token.
    console.error('Auth middleware error:', error.message);
    return res.status(500).json({ success: false, message: 'Authentication service unavailable' });
  }
};

module.exports = { protect };
