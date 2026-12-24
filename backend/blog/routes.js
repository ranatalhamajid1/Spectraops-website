const express = require('express');
const blog = require('./controller');
const { authenticateToken, requireRole } = require('../auth/middleware');

const router = express.Router();
const staff = [authenticateToken, requireRole('admin', 'content_manager')];

router.get('/', blog.getPublished);
router.get('/post/:slug', blog.getPost);
router.get('/admin', staff, blog.getAll);
router.post('/admin', staff, blog.createPost);
router.put('/admin/:id', staff, blog.updatePost);
router.delete('/admin/:id', staff, blog.deletePost);

module.exports = router;
