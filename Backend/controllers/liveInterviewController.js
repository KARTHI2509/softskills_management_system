/*
------------------------------------------------
File: liveInterviewController.js
Purpose: API Controller for live 1-on-1 mock interviews, WebRTC signaling, and evaluations.
Dependencies: ../models/LiveInterview, ../models/User
------------------------------------------------
*/

const LiveInterview = require('../models/LiveInterview');

const db = require('../config/db');
const { isUuid } = require('../utils/validators');

const SIGNAL_TYPES = new Set(['join-room', 'request-offer', 'offer', 'answer', 'ice-candidate', 'leave', 'hangup']);
const SESSION_STATUSES = new Set(['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED']);
const MAX_SIGNAL_BYTES = 64 * 1024;

const fail = (res, code, message) => res.status(code).json({ success: false, message });

/*
Loads a session and checks the caller may access it.
Returns { session } on success, or { error } with an HTTP response already sent.
*/
const loadAuthorizedSession = async (req, res, { facultyOnly = false } = {}) => {
  const { sessionId } = req.params;
  if (!isUuid(sessionId)) {
    fail(res, 400, 'Invalid session id.');
    return { error: true };
  }
  const session = await LiveInterview.getSessionById(sessionId);
  if (!session) {
    fail(res, 404, 'Live interview session not found.');
    return { error: true };
  }
  const uid = req.user.user_id;
  const isAdmin = req.user.role === 'ADMIN';
  const isFaculty = session.faculty_id === uid;
  const isStudent = session.student_id === uid;

  if (!(isAdmin || isFaculty || isStudent)) {
    fail(res, 403, 'You do not have access to this session.');
    return { error: true };
  }
  if (facultyOnly && !(isAdmin || isFaculty)) {
    fail(res, 403, 'Only the interviewing faculty member can perform this action.');
    return { error: true };
  }
  return { session, isAdmin, isFaculty, isStudent };
};

const scoreOrNull = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
};

module.exports = {
  /*
  POST /api/live-interview/schedule
  Faculty or Admin schedules a live 1-on-1 interview slot for a student.
  */
  scheduleSession: async (req, res, next) => {
    try {
      if (!['FACULTY', 'ADMIN'].includes(req.user.role)) {
        return fail(res, 403, 'Only faculty or admins can schedule live interviews.');
      }

      const { studentId, facultyId: reqFacultyId, title, category, scheduledAt } = req.body;
      const facultyId = req.user.role === 'FACULTY' ? req.user.user_id : reqFacultyId;

      if (!studentId || !scheduledAt) {
        return fail(res, 400, 'Student ID and Scheduled Date/Time are required.');
      }
      if (!isUuid(studentId) || !isUuid(facultyId)) {
        return fail(res, 400, 'Valid student and faculty ids are required.');
      }
      const when = new Date(scheduledAt);
      if (Number.isNaN(when.getTime())) {
        return fail(res, 400, 'Scheduled date/time is not valid.');
      }

      const people = await db.query(
        'SELECT user_id, role FROM users WHERE user_id = ANY($1::uuid[])',
        [[studentId, facultyId]]
      );
      const byId = Object.fromEntries(people.rows.map((r) => [r.user_id, r.role]));
      if (byId[studentId] !== 'STUDENT') return fail(res, 400, 'The selected student does not exist.');
      if (!['FACULTY', 'ADMIN'].includes(byId[facultyId])) return fail(res, 400, 'The selected interviewer does not exist.');

      const session = await LiveInterview.createSession({
        facultyId,
        studentId,
        title: typeof title === 'string' ? title.slice(0, 255) : undefined,
        category: typeof category === 'string' ? category.slice(0, 100) : undefined,
        scheduledAt: when.toISOString()
      });

      return res.status(201).json({
        success: true,
        message: 'Live interview session scheduled successfully.',
        session
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/live-interview/sessions
  Fetches scheduled and past live interview sessions for current logged-in user.
  */
  getSessions: async (req, res, next) => {
    try {
      let sessions = [];
      if (req.user.role === 'STUDENT') {
        sessions = await LiveInterview.getStudentSessions(req.user.user_id);
      } else {
        sessions = await LiveInterview.getFacultySessions(req.user.user_id);
      }

      return res.status(200).json({ success: true, sessions });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/live-interview/session/:sessionId
  Fetches details for a specific live session (participants and admins only).
  */
  getSessionDetails: async (req, res, next) => {
    try {
      const ctx = await loadAuthorizedSession(req, res);
      if (ctx.error) return undefined;
      return res.status(200).json({ success: true, session: ctx.session });
    } catch (error) {
      return next(error);
    }
  },

  /*
  PUT /api/live-interview/status/:sessionId
  Updates live session lifecycle state (SCHEDULED -> LIVE -> COMPLETED / CANCELLED).
  */
  updateSessionStatus: async (req, res, next) => {
    try {
      const ctx = await loadAuthorizedSession(req, res);
      if (ctx.error) return undefined;

      const { status } = req.body;
      if (!SESSION_STATUSES.has(status)) {
        return fail(res, 400, 'Invalid session status.');
      }
      const current = ctx.session.status;
      if (current === status) {
        return res.status(200).json({ success: true, session: ctx.session });
      }
      if (['COMPLETED', 'CANCELLED'].includes(current)) {
        return fail(res, 409, `This session is already ${current.toLowerCase()}.`);
      }
      // Students may join (LIVE) or leave (COMPLETED); only faculty/admin may cancel or reset.
      const studentAllowed = ['LIVE', 'COMPLETED'];
      if (ctx.isStudent && !ctx.isFaculty && !ctx.isAdmin && !studentAllowed.includes(status)) {
        return fail(res, 403, 'Only the interviewing faculty member can perform this action.');
      }

      const session = await LiveInterview.updateStatus(ctx.session.session_id, status);
      return res.status(200).json({ success: true, session });
    } catch (error) {
      return next(error);
    }
  },

  /*
  PUT /api/live-interview/reschedule/:sessionId
  Faculty updates schedule time, date, title, or category.
  */
  rescheduleSession: async (req, res, next) => {
    try {
      const ctx = await loadAuthorizedSession(req, res, { facultyOnly: true });
      if (ctx.error) return undefined;

      const { title, category, scheduledAt } = req.body;
      const when = new Date(scheduledAt);
      if (!scheduledAt || Number.isNaN(when.getTime())) {
        return fail(res, 400, 'A valid scheduled date and time are required.');
      }
      if (['COMPLETED', 'CANCELLED'].includes(ctx.session.status)) {
        return fail(res, 409, 'Finished sessions cannot be rescheduled.');
      }

      const session = await LiveInterview.rescheduleSession(ctx.session.session_id, {
        title: typeof title === 'string' ? title.slice(0, 255) : title,
        category: typeof category === 'string' ? category.slice(0, 100) : category,
        scheduledAt: when.toISOString()
      });

      return res.status(200).json({
        success: true,
        message: 'Live interview slot rescheduled successfully.',
        session
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/live-interview/evaluate/:sessionId
  Faculty submits live scorecard evaluation for a session.
  */
  submitEvaluation: async (req, res, next) => {
    try {
      const ctx = await loadAuthorizedSession(req, res, { facultyOnly: true });
      if (ctx.error) return undefined;

      const commScore = req.body.commScore ?? req.body.communicationScore;
      const techScore = req.body.techScore ?? req.body.technicalScore;
      const confScore = req.body.confScore ?? req.body.confidenceScore;
      const { feedback } = req.body;
      const scores = [scoreOrNull(commScore), scoreOrNull(techScore), scoreOrNull(confScore)];
      if (scores.some((n) => n === null)) {
        return fail(res, 400, 'Scores must be whole numbers between 0 and 100.');
      }

      const session = await LiveInterview.submitEvaluation(ctx.session.session_id, {
        commScore: scores[0],
        techScore: scores[1],
        confScore: scores[2],
        feedback: typeof feedback === 'string' ? feedback.slice(0, 5000) : ''
      });

      return res.status(200).json({
        success: true,
        message: 'Live interview evaluation submitted successfully.',
        session
      });
    } catch (error) {
      return next(error);
    }
  },

  /*
  POST /api/live-interview/signal/send
  WebRTC Signaling: Client sends SDP offer/answer or ICE candidate.
  The receiver is always the other participant of the session; it is not trusted from the client.
  */
  sendSignal: async (req, res, next) => {
    try {
      const { sessionId, signalType, payload } = req.body;
      if (!sessionId || !signalType || !payload) {
        return fail(res, 400, 'Invalid WebRTC signal payload.');
      }
      if (!SIGNAL_TYPES.has(signalType)) {
        return fail(res, 400, 'Unsupported signal type.');
      }
      if (Buffer.byteLength(JSON.stringify(payload)) > MAX_SIGNAL_BYTES) {
        return fail(res, 413, 'Signal payload too large.');
      }

      req.params.sessionId = sessionId;
      const ctx = await loadAuthorizedSession(req, res);
      if (ctx.error) return undefined;
      if (['COMPLETED', 'CANCELLED'].includes(ctx.session.status)) {
        return fail(res, 409, 'This session has ended.');
      }

      const senderId = req.user.user_id;
      const receiverId = senderId === ctx.session.faculty_id ? ctx.session.student_id : ctx.session.faculty_id;

      await LiveInterview.saveSignal({
        sessionId: ctx.session.session_id,
        senderId,
        receiverId,
        signalType,
        payload
      });

      return res.status(200).json({ success: true });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/live-interview/signal/poll/:sessionId
  WebRTC Signaling: Client polls for incoming SDP/ICE signals.
  */
  pollSignals: async (req, res, next) => {
    try {
      const ctx = await loadAuthorizedSession(req, res);
      if (ctx.error) return undefined;

      const signals = await LiveInterview.fetchAndClearSignals({
        sessionId: ctx.session.session_id,
        userId: req.user.user_id
      });

      return res.status(200).json({ success: true, signals });
    } catch (error) {
      return next(error);
    }
  },

  /*
  GET /api/live-interview/ice-servers
  Issues short-lived TURN credentials (or STUN fallback) from the backend only.
  */
  getIceServers: async (req, res) => {
    const crypto = require('crypto');
    const rawUrls = (process.env.TURN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);

    const stunUrls = rawUrls.filter((u) => u.startsWith('stun:'));
    const turnUrls = rawUrls.filter((u) => u.startsWith('turn:') || u.startsWith('turns:'));

    /** @type {Array<{ urls: string | string[], username?: string, credential?: string }>} */
    const iceServers = [];
    if (stunUrls.length > 0) {
      iceServers.push({ urls: stunUrls });
    }

    const sharedSecret = (process.env.TURN_SHARED_SECRET || '').trim();
    if (turnUrls.length > 0 && sharedSecret) {
      const ttl = 3600;
      const unixExpiry = Math.floor(Date.now() / 1000) + ttl;
      const username = `${unixExpiry}:${req.user.user_id}`;
      const credential = crypto.createHmac('sha1', sharedSecret).update(username).digest('base64');
      iceServers.push({ urls: turnUrls, username, credential });
    } else if (turnUrls.length > 0 && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({
        urls: turnUrls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL
      });
    }

    return res.status(200).json({ success: true, iceServers });
  }
};
