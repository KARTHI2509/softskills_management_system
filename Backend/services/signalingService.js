const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { isAllowedOrigin, JWT_SECRET } = require('../config/env');

function parseCookie(cookieHeader, name) {
  if (!cookieHeader) return '';
  const match = cookieHeader.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

/**
 * Initializes authenticated Socket.IO WebRTC signaling on the HTTP server.
 * @param {import('http').Server} httpServer
 */
function initSignalingServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed'));
      },
      credentials: true
    }
  });

  // Authenticate socket via httpOnly cookie or handshake auth token
  io.use(async (socket, next) => {
    try {
      const cookieToken = parseCookie(socket.handshake.headers.cookie, 'access_token');
      const authToken = String(socket.handshake.auth?.token || '').trim();
      const token = cookieToken || authToken;
      if (!token) return next(new Error('Unauthorized'));

      const decoded = /** @type {import('jsonwebtoken').JwtPayload} */ (
        jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })
      );
      if (decoded.jti) {
        const rev = await db.query('SELECT 1 FROM revoked_tokens WHERE jti = $1 LIMIT 1', [
          decoded.jti
        ]);
        if (rev.rows.length > 0) return next(new Error('Session revoked'));
      }

      const userRes = await db.query(
        'SELECT user_id, name, role FROM users WHERE user_id = $1',
        [decoded.id]
      );
      if (userRes.rows.length === 0) return next(new Error('User not found'));

      socket.data.user = userRes.rows[0];
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    socket.on('join-session', async ({ sessionId }) => {
      try {
        if (!sessionId) return;
        const res = await db.query(
          'SELECT session_id, faculty_id, student_id, status FROM live_interview_sessions WHERE session_id = $1',
          [sessionId]
        );
        const session = res.rows[0];
        if (!session) {
          socket.emit('session-error', { message: 'Interview session not found' });
          return;
        }
        const isParticipant =
          session.faculty_id === user.user_id ||
          session.student_id === user.user_id ||
          user.role === 'ADMIN';
        if (!isParticipant) {
          socket.emit('session-error', { message: 'Forbidden: not a session participant' });
          return;
        }

        const room = `session:${sessionId}`;
        await socket.join(room);
        socket.data.sessionId = sessionId;

        const sockets = await io.in(room).fetchSockets();
        const polite = session.student_id === user.user_id;
        socket.emit('joined-session', { sessionId, polite, peerCount: sockets.length });
        socket.to(room).emit('peer-joined', {
          userId: user.user_id,
          name: user.name,
          role: user.role
        });
      } catch (err) {
        console.error('[SIGNAL] join-session error:', err);
        socket.emit('session-error', { message: 'Failed to join session' });
      }
    });

    socket.on('signal', ({ sessionId, description, candidate }) => {
      if (!sessionId || socket.data.sessionId !== sessionId) return;
      socket.to(`session:${sessionId}`).emit('signal', {
        from: user.user_id,
        description,
        candidate
      });
    });

    socket.on('leave-session', ({ sessionId }) => {
      if (!sessionId) return;
      const room = `session:${sessionId}`;
      socket.leave(room);
      socket.to(room).emit('peer-left', { userId: user.user_id });
    });

    socket.on('disconnect', () => {
      if (socket.data.sessionId) {
        socket.to(`session:${socket.data.sessionId}`).emit('peer-left', {
          userId: user.user_id
        });
        // Clean up any stale legacy signaling rows for this session older than 1 hour
        db.query(
          `DELETE FROM webrtc_signals WHERE session_id = $1 AND created_at < NOW() - INTERVAL '1 hour'`,
          [socket.data.sessionId]
        ).catch(() => {});
      }
    });
  });

  // Periodic cleanup for abandoned call signaling data
  const cleanupTimer = setInterval(() => {
    db.query(`DELETE FROM webrtc_signals WHERE created_at < NOW() - INTERVAL '1 hour'`).catch(
      () => {}
    );
  }, 30 * 60 * 1000);
  cleanupTimer.unref();

  return io;
}

module.exports = { initSignalingServer };
