/*
------------------------------------------------
File: placementRoutes.js
Purpose: Maps placement officers analytics views.
Responsibilities: Exposes routes for eligible candidate shortlists and department comparison charts.
Dependencies: express, placementController, authMiddleware, roleMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const placementController = require('../controllers/placementController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const { validate } = require('../middleware/validate');
const { placementSchemas } = require('../validators/schemas');

// Analytics & Eligible Shortlist
router.get('/eligible', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.getEligibleStudents);
router.get('/department-comparison', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.getDepartmentComparison);
router.get('/analytics', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.getAnalytics);
router.get('/nirf-report', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.getNirfReport);

// Student Profile Verification
router.get('/students', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.listStudentsForVerification);
router.put('/students/:studentId/verify', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), validate(placementSchemas.verifyStudent), placementController.verifyStudentProfile);

// Campus Placement Drives & Applications
router.get('/drives', protect, placementController.listDrives);
router.post('/drives', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), validate(placementSchemas.createDrive), placementController.createDrive);
router.put('/drives/:driveId/status', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), validate(placementSchemas.updateDriveStatus), placementController.updateDriveStatus);
router.post('/drives/:driveId/apply', protect, authorize('STUDENT'), placementController.applyToDrive);
router.get('/drives/:driveId/applications', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.getDriveApplications);
router.get('/drives/:driveId/export-csv', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), placementController.exportDriveCsv);
router.get('/my-applications', protect, authorize('STUDENT'), placementController.getMyApplications);
router.put('/applications/:applicationId', protect, authorize('PLACEMENT_OFFICER', 'ADMIN'), validate(placementSchemas.updateApplication), placementController.updateApplication);

module.exports = router;
