const express = require('express');
const auth = require('./controller');
const { authenticateToken } = require('./middleware');
const { limit } = require('../lib/limits');

const router = express.Router();
const attempts = () => limit({ minutes: 15, max: 5, onlyFailures: true, message: 'Too many failed attempts. Wait 15 minutes, then try again.' });

router.post('/login', attempts(), auth.login);
router.post('/verify-mfa', attempts(), auth.verifyMfa);
router.post('/refresh', auth.refresh);
router.post('/logout', auth.logout);

const passwordOrCode = attempts();
router.get('/mfa', authenticateToken, auth.mfaStatus);
router.post('/setup-mfa', authenticateToken, auth.setupMfa);
router.post('/activate-mfa', authenticateToken, passwordOrCode, auth.activateMfa);
router.post('/disable-mfa', authenticateToken, passwordOrCode, auth.disableMfa);

module.exports = router;
