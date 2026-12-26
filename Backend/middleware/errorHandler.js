/*
------------------------------------------------
File: errorHandler.js
Purpose: Captures system runtime errors globally.
Responsibilities: Intercepts Express errors and outputs clean JSON packages.
Dependencies: dotenv
------------------------------------------------
*/

/*
Global error handling middleware.
Intercepts errors, sets response statuses, and formats return payloads.
*/
const errorHandler = (err, req, res, _next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  console.error('System Exception caught:', err.message, err.stack);

  const isProd = process.env.NODE_ENV === 'production';
  // In production never leak internals (SQL errors, file paths) for server-side failures.
  const message = isProd && statusCode >= 500
    ? 'Something went wrong on our side. Please try again.'
    : (err.message || 'Internal Server Error');

  res.status(statusCode).json({
    success: false,
    message,
    stack: isProd ? null : err.stack
  });
};

module.exports = { errorHandler };
