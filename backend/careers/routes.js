const express = require('express');
const careers = require('./controller');
const { authenticateToken, requireRole } = require('../auth/middleware');
const { limit } = require('../lib/limits');

const router = express.Router();
const staff = [authenticateToken, requireRole('admin', 'hr')];

router.get('/jobs', careers.getOpenJobs);
router.post('/apply', limit({ minutes: 60, max: 5, message: 'You’ve sent several applications already. Try again in an hour.' }), careers.apply);

router.get('/admin/jobs', staff, careers.getAllJobs);
router.post('/admin/jobs', staff, careers.createJob);
router.put('/admin/jobs/:id/open', staff, careers.setJobOpen);
router.get('/admin/applications', staff, careers.getApplications);
router.put('/admin/applications/:id/status', staff, careers.updateApplication);

module.exports = router;
