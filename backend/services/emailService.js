const nodemailer = require('nodemailer');
const db = require('../config/database');
const { escapeHtml } = require('../lib/input');

const OFFICE = process.env.NOTIFY_EMAIL || 'spectraopsofficial@gmail.com';
const isOn = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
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
        from: { name: 'SpectraOps website', address: process.env.SMTP_USER },
        to: OFFICE,
        replyTo,
        subject: oneLine(subject),
        text: filled.map(([label, value]) => `${label}: ${value}`).join('\n'),
        html: `<table style="font:15px/1.5 Arial,sans-serif;color:#17242e">${filled.map(([label, value]) => `<tr><td style="padding:4px 16px 4px 0;vertical-align:top;color:#566874">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`
    };
}

// The enquiry is already saved when this runs, so a mail problem is recorded
// for staff and never shown to the visitor.
async function tellOffice(message, type, relatedId) {
    let status = 'sent';
    let problem = null;
    try {
        if (!isOn()) throw new Error('Email isn’t set up (SMTP_USER and SMTP_PASS).');
        await getTransport().sendMail(buildMessage(message));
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

module.exports = { buildMessage, isOn, tellOffice };
