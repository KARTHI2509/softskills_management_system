/*
------------------------------------------------
File: server.js
Purpose: Entry server file.
Responsibilities: Mounts express, global middlewares, routing hubs, database connection test, and port listeners.
Dependencies: express, cors, dotenv, routes registry, middlewares registry
------------------------------------------------
*/

const express = require('express');
const cors = require('cors');
const path = require('path');
// Validates environment first: throws in production if JWT_SECRET is missing/weak.
const { CORS_ORIGINS, isProd } = require('./config/env');
const { securityHeaders } = require('./middleware/securityHeaders');
const { createRateLimiter } = require('./middleware/rateLimiter');
const { ensureSchema } = require('./config/ensureSchema');

// Bypass proxy configuration that hangs outgoing network requests on this system
delete process.env.HTTP_PROXY;
delete process.env.HTTPS_PROXY;
delete process.env.http_proxy;
delete process.env.https_proxy;

// Middleware imports
const { requestLogger } = require('./middleware/loggingMiddleware');
const { errorHandler } = require('./middleware/errorHandler');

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

// Background Jobs
const { startOverdueTaskJob } = require('./jobs/overdueTaskJob');

// Initialize application
const app = express();

// Global Middlewares
// Render/Vercel/other proxies: needed so rate limiting sees the real client IP.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser clients (no Origin header) and the configured frontends.
    if (!origin || CORS_ORIGINS.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(requestLogger);

// Static uploads path mapping for local storage files buffering
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Health Check API
app.get('/api/health', (req, res) => {
  res.status(200).json({ 
    success: true, 
    status: 'UP', 
    timestamp: new Date(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Rate limits. Live-interview signaling polls frequently, so it gets its own, higher budget.
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many attempts. Please wait a few minutes and try again.'
});
const apiLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 1500 });
const liveLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 600 });

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth/send-otp', authLimiter);
app.use('/api/auth/change-password', authLimiter);
app.use('/api/live-interview', liveLimiter);
app.use('/api', (req, res, next) =>
  req.path.startsWith('/live-interview') || req.path === '/health' ? next() : apiLimiter(req, res, next)
);

// Mount Specific API Routes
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


// Fallback Route (404 Page)
app.use((req, res, next) => {
  res.status(404);
  const error = new Error(`Not Found - ${req.originalUrl}`);
  next(error);
});

// Centralized Error Interceptor
app.use(errorHandler);

// Listen
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`Server started in ${process.env.NODE_ENV || 'development'} mode on port: ${PORT}`);
  ensureSchema().catch((err) => console.error('[SCHEMA] Startup migration failed:', err.message));
  // Start background jobs
  startOverdueTaskJob();
});

// Process-level safety nets.
// A rejected promise is logged; an uncaught exception leaves the process in an unknown state,
// so we exit and let the platform (Render/Docker) restart a clean instance.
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

module.exports = app;
