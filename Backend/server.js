/*
------------------------------------------------
File: server.js
Purpose: Entry server file.
Responsibilities: Mounts express, security middlewares, WebSocket signaling, routing hubs, and error handling.
------------------------------------------------
*/

const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const { isAllowedOrigin } = require('./config/env');
const { securityHeaders } = require('./middleware/securityHeaders');
const { csrfProtection } = require('./middleware/csrfMiddleware');
const { protect } = require('./middleware/authMiddleware');
const { UPLOADS_DIR } = require('./middleware/uploadMiddleware');
const { ensureSchema } = require('./config/ensureSchema');
const { requestLogger } = require('./middleware/loggingMiddleware');
const { errorHandler } = require('./middleware/errorHandler');

delete process.env.HTTP_PROXY;
delete process.env.HTTPS_PROXY;
delete process.env.http_proxy;
delete process.env.https_proxy;

// Route imports
const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const placementRoutes = require('./routes/placementRoutes');
const communicationRoutes = require('./routes/communicationRoutes');
const mockInterviewRoutes = require('./routes/mockInterviewRoutes');
const groupDiscussionRoutes = require('./routes/groupDiscussionRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const aptitudeRoutes = require('./routes/aptitudeRoutes');
const reportRoutes = require('./routes/reportRoutes');
const advisorRoutes = require('./routes/advisorRoutes');
const forumRoutes = require('./routes/forumRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const codingRoutes = require('./routes/codingRoutes');
const adminRoutes = require('./routes/adminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const liveInterviewRoutes = require('./routes/liveInterviewRoutes');

const { startOverdueTaskJob } = require('./jobs/overdueTaskJob');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(/** @type {any} */ (helmet)({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      console.warn(`[CORS] Blocked origin: ${origin}`);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    maxAge: 86400
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(csrfProtection);
app.use(requestLogger);

// Protected file download route (replaces public static /uploads)
app.get('/api/uploads/:filename', protect, (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName.includes('..')) {
    return res.status(400).json({ success: false, message: 'Invalid filename' });
  }
  const fullPath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ success: false, message: 'File not found' });
  }
  return res.sendFile(fullPath);
});

// Health Check API
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    status: 'UP',
    timestamp: new Date(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Rate limiters (strict in production, generous in dev/test for E2E suites)
const isProd = process.env.NODE_ENV === 'production';
const authLimiter = /** @type {any} */ (rateLimit)({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 30 : 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please wait a few minutes and try again.' }
});
const apiLimiter = /** @type {any} */ (rateLimit)({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 1500 : 10000,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth/send-otp', authLimiter);
app.use('/api/auth/change-password', authLimiter);
app.use('/api', (req, res, next) => (req.path === '/health' ? next() : apiLimiter(req, res, next)));

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/faculty', facultyRoutes);
app.use('/api/placement', placementRoutes);
app.use('/api/communication', communicationRoutes);
app.use('/api/mock-interview', mockInterviewRoutes);
app.use('/api/live-interview', liveInterviewRoutes);
app.use('/api/group-discussion', groupDiscussionRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/aptitude', aptitudeRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/advisor', advisorRoutes);
app.use('/api/forum', forumRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/coding', codingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);

app.use((req, res, next) => {
  res.status(404);
  next(new Error(`Not Found - ${req.originalUrl}`));
});

app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

if (require.main === module) {
  const { initSignalingServer } = require('./services/signalingService');
  initSignalingServer(server);
  server.listen(PORT, () => {
    console.log(`Server started in ${process.env.NODE_ENV || 'development'} mode on port: ${PORT}`);
    ensureSchema().catch((err) => console.error('[SCHEMA] Startup migration failed:', err.message));
    startOverdueTaskJob();
  });

  process.on('unhandledRejection', (err) => {
    const detail = err instanceof Error && err.stack ? err.stack : err;
    console.error('Unhandled Rejection:', detail);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err && err.stack ? err.stack : err);
    server.close(() => process.exit(1));
    setTimeout(() => process.exit(1), 5000).unref();
  });
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
  });
}

module.exports = app;
