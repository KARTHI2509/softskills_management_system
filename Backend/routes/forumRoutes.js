/*
------------------------------------------------
File: forumRoutes.js
Purpose: Maps Discussion Forum post/comment endpoints.
Dependencies: express, forumController, authMiddleware
------------------------------------------------
*/

const express = require('express');
const router = express.Router();
const forumController = require('../controllers/forumController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validate');
const { moduleSchemas } = require('../validators/schemas');

router.get('/posts', protect, forumController.listPosts);
router.post('/posts', protect, validate(moduleSchemas.forumPost), forumController.createPost);
router.get('/posts/:postId/comments', protect, forumController.listComments);
router.post('/posts/:postId/comments', protect, validate(moduleSchemas.forumComment), forumController.addComment);
router.post('/posts/:postId/like', protect, forumController.likePost);

module.exports = router;
