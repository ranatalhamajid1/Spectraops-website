const path = require('path');
const express = require('express');
const helmet = require('helmet');
const { limit } = require('./lib/limits');
const { siteKey } = require('./lib/humanCheck');

const DIST = path.join(__dirname, '../frontend/dist');
const app = express();
app.disable('x-powered-by');

app.use(helmet({
    contentSecurityPolicy: {
        useDefaults: false,
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
            styleSrc: ["'self'"],
            imgSrc: ["'self'", 'data:'],
            fontSrc: ["'self'"],
            // The password tool asks this service from the browser, so the
            // password never reaches our server.
            connectSrc: ["'self'", 'https://api.pwnedpasswords.com'],
            frameSrc: ['https://challenges.cloudflare.com'],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors: ["'none'"],
            ...(process.env.RENDER ? { upgradeInsecureRequests: [] } : {})
        }
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    frameguard: { action: 'deny' }
}));
app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    next();
});

app.get('/api/health', (req, res) => res.json({ success: true, status: 'healthy' }));

// The site and its API share one address, so no other site needs access and
// there is no CORS setup.
app.use('/api', limit({ minutes: 15, max: 300, message: 'Too many requests. Wait a few minutes, then try again.' }));
app.use('/api', express.json({ limit: '150kb' }));
app.use('/api', (req, res, next) => {
    req.body ||= {};
    res.setHeader('Cache-Control', 'no-store');
    next();
});

app.get('/api/config', (req, res) => res.json({ success: true, turnstileSiteKey: siteKey() }));
app.use('/api/auth', require('./auth/routes'));
app.use('/api/users', require('./users/routes'));
app.use('/api/crm', require('./crm/routes'));
app.use('/api/careers', require('./careers/routes'));
app.use('/api/blog', require('./blog/routes'));
app.use('/api/tools', require('./tools/routes'));
app.use('/api/domains', require('./domains/routes'));
app.use('/api/status', require('./status/routes'));
app.use('/api', (req, res) => res.status(404).json({ success: false, error: 'There’s nothing at this address.' }));

// Vite puts a fingerprint in the name of everything under /assets.
app.use('/assets', express.static(path.join(DIST, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
app.use(express.static(DIST, { maxAge: '1h', index: false, redirect: false }));
app.get('*', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST, 'index.html'), (err) => err && next(err));
});

// Four arguments mark this as Express's error handler.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    if (res.headersSent) return res.end();
    const message = err.type === 'entity.too.large' ? 'That’s too much text to send.' : err.type === 'entity.parse.failed' ? 'That request couldn’t be read.' : status === 404 ? 'There’s nothing at this address.' : 'Something went wrong on our side.';
    res.status(status).json({ success: false, error: message });
});

module.exports = app;
