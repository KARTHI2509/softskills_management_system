/*
------------------------------------------------
File: authRoutes.js
Purpose: Maps user session actions and profile CRUD endpoints.
Responsibilities: Mounts register, login, profile edit routes, binding validations.
Dependencies: express, authController, authMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { authSchemas } = require('../validators/schemas');

/*
POST /api/auth/register
Registers a student or faculty account.
*/
router.post('/register', validate(authSchemas.register), authController.register);

/*
POST /api/auth/login
Authenticates credentials.
*/
router.post('/login', validate(authSchemas.login), authController.login);

/*
POST /api/auth/refresh
Rotates refresh cookie and issues a fresh access cookie.
*/
router.post('/refresh', authController.refresh);

/*
POST /api/auth/logout
Destroys session references and clears cookies.
*/
router.post('/logout', authController.logout);

/*
POST /api/auth/forgot-password
Dispatches reset code email.
*/
router.post('/forgot-password', validate(authSchemas.forgotPassword), authController.forgotPassword);

/*
POST /api/auth/reset-password
Resets credentials.
*/
router.post('/reset-password', validate(authSchemas.resetPassword), authController.resetPassword);

/*
GET /api/auth/profile
Pulls authenticated profile parameters.
*/
router.get('/profile', protect, authController.getProfile);

/*
PUT /api/auth/profile
Saves profile changes.
*/
router.put('/profile', protect, validate(authSchemas.updateProfile), authController.updateProfile);
router.put('/change-password', protect, validate(authSchemas.changePassword), authController.changePassword);
router.post('/send-otp', protect, validate(authSchemas.sendOtp), authController.sendOTP);
router.get('/settings', protect, authController.getSettings);
router.put('/settings', protect, validate(authSchemas.updateSettings), authController.updateSettings);

module.exports = router;
