const { InputError } = require('./input');
const { visitorAddress } = require('./visitorAddress');

// Cloudflare Turnstile. The site key is public; the secret stays on the server.
const DEFAULT_SITE_KEY = '0x4AAAAAAADfvFiAFXfuF1gcZ';
const isOn = () => process.env.TURNSTILE_ENABLED !== 'false' && Boolean(process.env.TURNSTILE_SECRET_KEY);
const siteKey = () => (isOn() ? process.env.TURNSTILE_SITE_KEY || DEFAULT_SITE_KEY : null);

async function requireHuman(req) {
    if (!isOn()) return;
    const token = req.body.turnstileToken;
    if (typeof token !== 'string' || !token) throw new InputError('Complete the “I’m human” check, then send again.');
    let passed;
    try {
        const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token, remoteip: visitorAddress(req) }),
            signal: AbortSignal.timeout(6000)
        });
        passed = (await response.json()).success === true;
    } catch (err) {
        console.error('Turnstile could not be reached:', err.message);
        throw new InputError('We couldn’t reach the “I’m human” check. Try again, or email spectraopsofficial@gmail.com.');
    }
    if (!passed) throw new InputError('The “I’m human” check expired. Do it once more, then send.');
}

module.exports = { isOn, requireHuman, siteKey };
