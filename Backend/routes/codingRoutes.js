/*
------------------------------------------------
File: codingRoutes.js
Purpose: Maps placement coding challenges endpoints.
Responsibilities: Exposes routes for challenge lists and code execution run triggers.
Dependencies: express, codingController, authMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const codingController = require('../controllers/codingController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { moduleSchemas } = require('../validators/schemas');

/*
GET /api/coding/challenges
Returns list of active coding assessments.
*/
router.get('/challenges', protect, codingController.getChallenges);

/*
POST /api/coding/run
Evaluates student submitted code logic.
*/
router.post('/run', protect, validate(moduleSchemas.codingRun), codingController.runTestCases);

module.exports = router;
