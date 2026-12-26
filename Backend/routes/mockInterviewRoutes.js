/*
------------------------------------------------
File: mockInterviewRoutes.js
Purpose: Maps mock interview upload processes.
Responsibilities: Configures multer file parsers and maps question requests and AI evaluation requests.
Dependencies: express, multer, mockInterviewController, authMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const mockInterviewController = require('../controllers/mockInterviewController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { mediaUpload } = require('../middleware/uploadMiddleware');
const { moduleSchemas } = require('../validators/schemas');

/*
GET /api/mock-interview/questions
Fetches interview questions.
*/
router.get('/questions', protect, mockInterviewController.getQuestions);

/*
POST /api/mock-interview/upload-recording
Interprets video file inputs, uploads to Cloudinary, and registers a mock interview session.
*/
router.post('/upload-recording', protect, mediaUpload.single('video'), mockInterviewController.uploadRecording);

/*
POST /api/mock-interview/ai-evaluate
Resolves audio/video metrics using AI model feedback.
*/
router.post('/ai-evaluate', protect, validate(moduleSchemas.mockAiEvaluate), mockInterviewController.requestAIEvaluation);

router.post('/follow-up', protect, validate(moduleSchemas.mockFollowUp), mockInterviewController.requestFollowUp);

/*
GET /api/mock-interview/history
Fetches mock interview session evaluations.
*/
router.get('/history', protect, mockInterviewController.getHistory);

module.exports = router;
