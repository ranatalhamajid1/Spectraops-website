const { randomUUID } = require('node:crypto');
const nodemailer = require('nodemailer');
const db = require('../config/database');
const { escapeHtml } = require('../lib/input');

const OFFICE = process.env.NOTIFY_EMAIL || 'spectraopsofficial@gmail.com';
// Resend's own address works without a domain, but only delivers to the address the Resend account was made with.
const RESEND_SENDER = 'SpectraOps website <onboarding@resend.dev>';
const usesResend = () => Boolean(process.env.RESEND_API_KEY);
const isOn = () => usesResend() || Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
let transport;

function getTransport() {
    transport ||= nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        requireTLS: process.env.SMTP_SECURE !== 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        connectionTimeout: 10000
    });
    return transport;
}

const oneLine = (value) => String(value).replace(/[\r\n]+/g, ' ').slice(0, 200);

// Everything in "rows" was typed by a visitor, so it is escaped.
function buildMessage({ subject, rows, replyTo }) {
    const filled = rows.filter(([, value]) => value);
    return {
        to: OFFICE,
        replyTo,
        subject: oneLine(subject),
        text: filled.map(([label, value]) => `${label}: ${value}`).join('\n'),
        html: `<table style="font:15px/1.5 Arial,sans-serif;color:#17242e">${filled.map(([label, value]) => `<tr><td style="padding:4px 16px 4px 0;vertical-align:top;color:#566874">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`
    };
}

class MailProblem extends Error {}

function explain(status, answer) {
    if (status === 401) return 'Resend didn’t accept the key. Check RESEND_API_KEY.';
    if (status === 403 && /testing emails/i.test(answer.message)) return `Resend will only deliver to the address its account was made with. Make the account with ${OFFICE}, or verify a domain there and set MAIL_FROM.`;
    if (/quota/.test(answer.name)) return 'Resend’s limit for now has been reached.';
    return `Resend answered ${status}: ${oneLine(answer.message || 'no reason given')}`;
}

// Render's free servers can't open mail ports, so this goes over HTTPS.
// The same key on each try means a repeat can't arrive twice.
async function sendWithResend({ to, replyTo, subject, text, html }, pause) {
    const request = {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({ from: process.env.MAIL_FROM || RESEND_SENDER, to: [to], reply_to: replyTo, subject, text, html })
    };
    for (let tries = 1; ; tries++) {
        let problem;
        try {
            const response = await fetch('https://api.resend.com/emails', { ...request, signal: AbortSignal.timeout(10000) });
            if (response.ok) return;
            const answer = await response.json().catch(() => ({}));
            problem = explain(response.status, answer);
            const worthAnother = response.status >= 500 || (response.status === 429 && !/quota/.test(answer.name));
            if (!worthAnother) throw new MailProblem(problem);
        } catch (err) {
            if (err instanceof MailProblem) throw err;
            problem ||= 'Resend couldn’t be reached.';
        }
        if (tries === 3) throw new MailProblem(problem);
        await new Promise((resolve) => setTimeout(resolve, pause * tries));
    }
}

async function send(message, pause = 2000) {
    if (!isOn()) throw new MailProblem('Email isn’t set up. Add RESEND_API_KEY.');
    const built = buildMessage(message);
    if (usesResend()) return sendWithResend(built, pause);
    await getTransport().sendMail({ ...built, from: { name: 'SpectraOps website', address: process.env.SMTP_USER } });
}

// For the button on the staff page.
const sendTest = () => send({ subject: 'Test from the SpectraOps website', rows: [['Result', 'Email notifications work.']] }, 500);

// The enquiry is already saved when this runs, so a mail problem is recorded
// for staff and never shown to the visitor.
async function tellOffice(message, type, relatedId) {
    let status = 'sent';
    let problem = null;
    try {
        await send(message);
    } catch (err) {
        status = 'failed';
        problem = err.message;
        console.error('Notification email was not sent:', err.message);
    }
    await db.run(
        'INSERT INTO email_notifications (recipient_email, subject, email_type, related_id, status, error_message) VALUES (?, ?, ?, ?, ?, ?)',
        [OFFICE, oneLine(message.subject), type, relatedId, status, problem]
    ).catch((err) => console.error('Email log failed:', err.message));
}

module.exports = { OFFICE, buildMessage, isOn, send, sendTest, tellOffice };
