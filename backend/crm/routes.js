const express = require('express');
const crm = require('./controller');
const { authenticateToken, requireRole } = require('../auth/middleware');
const { limit } = require('../lib/limits');

const router = express.Router();
const forms = limit({ minutes: 60, max: 8, message: 'You’ve sent several forms already. Wait an hour, or email spectraopsofficial@gmail.com.' });

router.post('/leads', forms, crm.createLead);
router.post('/formation', forms, crm.requestFormation);

router.use(authenticateToken);
router.get('/leads', requireRole('admin', 'sales', 'support'), crm.getLeads);
router.put('/leads/:id', requireRole('admin', 'sales', 'support'), crm.updateLead);
router.get('/orders', requireRole('admin', 'sales', 'support', 'finance'), crm.getOrders);
router.put('/orders/:id', requireRole('admin', 'sales', 'support', 'finance'), crm.updateOrder);

module.exports = router;
