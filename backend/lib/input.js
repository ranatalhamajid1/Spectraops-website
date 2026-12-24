// Small checks for values that arrive from forms.

class InputError extends Error {
    constructor(message) {
        super(message);
        this.status = 400;
        this.isInputError = true;
    }
}

function text(value, label, { max = 200, required = false } = {}) {
    if (value === undefined || value === null || value === '') {
        if (required) throw new InputError(`${label} is required.`);
        return null;
    }
    if (typeof value !== 'string') throw new InputError(`${label} must be text.`);
    const trimmed = value.trim();
    if (!trimmed && required) throw new InputError(`${label} is required.`);
    if (trimmed.length > max) throw new InputError(`${label} is too long. The limit is ${max} characters.`);
    return trimmed || null;
}

function email(value, label = 'Email') {
    const address = text(value, label, { max: 254, required: true });
    if (!/^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\]{2,}$/.test(address)) throw new InputError(`${label} doesn’t look like an email address.`);
    return address;
}

function oneOf(value, label, allowed) {
    if (!allowed.includes(value)) throw new InputError(`${label} isn’t one of the choices.`);
    return value;
}

function someOf(value, label, allowed) {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) throw new InputError(`${label} must be a list.`);
    return [...new Set(value.map((item) => oneOf(item, label, allowed)))];
}

function webLink(value, label, { required = false } = {}) {
    const link = text(value, label, { max: 500, required });
    if (!link) return null;
    try {
        const url = new URL(link);
        if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
    } catch {
        // Falls through to the message below.
    }
    throw new InputError(`${label} must be a full link that starts with https://.`);
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Wraps a route: known mistakes get their own message, anything else is
// logged here and the visitor sees a general one.
const route = (handler) => async (req, res) => {
    try {
        await handler(req, res);
    } catch (err) {
        if (err.isInputError || err.isToolError) return res.status(err.status).json({ success: false, error: err.message });
        console.error(`${req.method} ${req.baseUrl}${req.path}:`, err);
        res.status(500).json({ success: false, error: 'Something went wrong on our side. Try again in a minute.' });
    }
};

module.exports = { InputError, email, escapeHtml, oneOf, route, someOf, text, webLink };
