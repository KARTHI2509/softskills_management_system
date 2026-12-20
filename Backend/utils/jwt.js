/*
------------------------------------------------
File: jwt.js
Purpose: Manages JSON Web Token signing.
Responsibilities: Encodes user payload and assigns standard 24h expiration settings.
Dependencies: jsonwebtoken, config/env
------------------------------------------------
*/

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');

/*
Generates a JWT token for a specific user ID.
Params: id (user_id).
Returns: JWT signed token string.
*/
const generateToken = (id) => {
  return jwt.sign({ id }, JWT_SECRET, { expiresIn: '24h' });
};

module.exports = { generateToken };
