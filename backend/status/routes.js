const express = require('express');
const db = require('../config/database');
const { authenticateToken, requireRole } = require('../auth/middleware');
const { InputError, route } = require('../lib/input');
const { limit } = require('../lib/limits');
const emailService = require('../services/emailService');
const humanCheck = require('../lib/humanCheck');

const router = express.Router();
router.use(authenticateToken);

// Counted from the database each time.
router.get('/overview', route(async (req, res) => {
    const [leads, orders, applications, tools] = await Promise.all([
        db.get("SELECT COUNT(*) AS total, COALESCE(SUM(status = 'new'), 0) AS waiting FROM crm_leads"),
        db.get("SELECT COUNT(*) AS total, COALESCE(SUM(status IN ('pending', 'processing')), 0) AS open, COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount END), 0) AS paid FROM crm_orders"),
        db.get("SELECT COUNT(*) AS total, COALESCE(SUM(status = 'applied'), 0) AS waiting FROM job_applications"),
        db.all("SELECT tool_name AS name, COUNT(*) AS runs, SUM(success = 0) AS failed FROM security_tool_usage WHERE created_at >= datetime('now', '-30 days') GROUP BY tool_name ORDER BY runs DESC")
    ]);
    res.json({ success: true, leads, orders, applications, tools });
}));

// Says which services are connected, never their keys.
router.get('/connections', requireRole('admin'), route(async (req, res) => {
    const failed = await db.get("SELECT COUNT(*) AS count, (SELECT error_message FROM email_notifications WHERE status = 'failed' ORDER BY id DESC LIMIT 1) AS reason FROM email_notifications WHERE status = 'failed'");
    res.json({
        success: true,
        failedEmails: failed.count,
        lastProblem: failed.reason,
        office: emailService.OFFICE,
        connections: [
            { name: 'Email notifications', on: emailService.isOn(), settings: 'RESEND_API_KEY' },
            { name: '“I’m human” check on forms', on: humanCheck.isOn(), settings: 'TURNSTILE_SECRET_KEY' },
            { name: 'Email breach tool', on: Boolean(process.env.HIBP_API_KEY), settings: 'HIBP_API_KEY' },
            { name: 'Link and file scanners', on: Boolean(process.env.VIRUSTOTAL_API_KEY), settings: 'VIRUSTOTAL_API_KEY' },
            { name: 'IP reputation tool', on: Boolean(process.env.ABUSEIPDB_API_KEY), settings: 'ABUSEIPDB_API_KEY' }
        ]
    });
}));

const fewTests = limit({ minutes: 60, max: 5, message: 'That’s 5 test emails in an hour. Try again later.' });
router.post('/connections/test-email', requireRole('admin'), fewTests, route(async (req, res) => {
    try {
        await emailService.sendTest();
    } catch (err) {
        console.error('Test email was not sent:', err.message);
        throw new InputError(err.message);
    }
    res.json({ success: true });
}));

module.exports = router;
