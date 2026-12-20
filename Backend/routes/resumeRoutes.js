/*
------------------------------------------------
File: resumeRoutes.js
Purpose: Maps resume ATS checker and builder actions.
Responsibilities: Integrates PDF file uploads and routes history lists.
Dependencies: express, multer, resumeController, authMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const resumeController = require('../controllers/resumeController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { resumeUpload } = require('../middleware/uploadMiddleware');
const { moduleSchemas } = require('../validators/schemas');

/*
POST /api/resume/upload
Receives file, uploads to Cloudinary, runs ATS checks, returns score and AI recommendations.
*/
router.post('/upload', protect, resumeUpload.single('resume'), resumeController.uploadResume);

/*
GET /api/resume/history
Retrieves previous ATS evaluation scores log.
*/
router.get('/history', protect, resumeController.getHistory);

/*
POST /api/resume/ai-rewrite
Rewrites a portion of user resume.
*/
router.post('/ai-rewrite', protect, validate(moduleSchemas.resumeAiRewrite), resumeController.aiRewriteResume);

/*
POST /api/resume/evaluate-json
Evaluates JSON structured resume in real-time.
*/
router.post('/evaluate-json', protect, validate(moduleSchemas.resumeEvaluateJson), resumeController.evaluateJsonResume);

module.exports = router;
