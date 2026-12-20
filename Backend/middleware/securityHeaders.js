/*
------------------------------------------------
File: securityHeaders.js
Purpose: Sets baseline HTTP security headers (a small subset of what helmet provides).
------------------------------------------------
*/

const securityHeaders = (req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  next();
};

module.exports = { securityHeaders };
