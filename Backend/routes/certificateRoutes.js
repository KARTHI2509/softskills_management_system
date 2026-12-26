/*
------------------------------------------------
File: certificateRoutes.js
Purpose: Maps certified verification actions.
Dependencies: express, certificateController, authMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const certificateController = require('../controllers/certificateController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { moduleSchemas } = require('../validators/schemas');

router.get('/verify/:hash', certificateController.verifyCertificate);
router.get('/', protect, certificateController.listCertificates);
router.post('/claim', protect, validate(moduleSchemas.certificateClaim), certificateController.claimCertificate);

module.exports = router;
