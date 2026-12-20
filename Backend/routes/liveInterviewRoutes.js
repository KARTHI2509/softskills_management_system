/*
------------------------------------------------
File: liveInterviewRoutes.js
Purpose: Express routes for live WebRTC 1-on-1 mock interviews.
Dependencies: express, authMiddleware, liveInterviewController
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { liveInterviewSchemas } = require('../validators/schemas');
const liveInterviewController = require('../controllers/liveInterviewController');

// All routes require authentication
router.use(protect);


// Schedule & Sessions
router.post('/schedule', validate(liveInterviewSchemas.schedule), liveInterviewController.scheduleSession);
router.get('/sessions', liveInterviewController.getSessions);
router.get('/session/:sessionId', liveInterviewController.getSessionDetails);
router.put('/status/:sessionId', validate(liveInterviewSchemas.updateStatus), liveInterviewController.updateSessionStatus);
router.put('/reschedule/:sessionId', validate(liveInterviewSchemas.reschedule), liveInterviewController.rescheduleSession);
router.post('/evaluate/:sessionId', validate(liveInterviewSchemas.evaluate), liveInterviewController.submitEvaluation);


// WebRTC ICE / TURN credentials & Signaling
router.get('/ice-servers', liveInterviewController.getIceServers);
router.post('/signal/send', validate(liveInterviewSchemas.signalSend), liveInterviewController.sendSignal);
router.get('/signal/poll/:sessionId', liveInterviewController.pollSignals);

module.exports = router;
