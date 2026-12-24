const express = require('express');
const { InputError, route, text } = require('../lib/input');
const { limit } = require('../lib/limits');
const { readHostname } = require('../lib/publicFetch');
const { askRegistry } = require('../tools/registry');

const router = express.Router();
const ENDINGS = ['com', 'net', 'org', 'app', 'dev', 'pk'];

// "available" is true, false, or null when the registry can't be asked.
async function check(domain) {
    try {
        const { registered } = await askRegistry(domain);
        return { domain, available: registered === null ? null : !registered };
    } catch {
        return { domain, available: null };
    }
}

router.post('/search', limit({ minutes: 15, max: 20, message: 'You’ve searched a lot of names. Wait 15 minutes, then carry on.' }), route(async (req, res) => {
    const typed = text(req.body.name, 'Name', { max: 253, required: true }).toLowerCase().replace(/^www\./, '');
    const domain = typed.includes('.') ? readHostname(typed) : null;
    const name = (domain || typed).split('.')[0];
    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) throw new InputError('Use letters, numbers and hyphens, like my-company.');
    const names = [...new Set([domain, ...ENDINGS.map((ending) => `${name}.${ending}`)].filter(Boolean))].slice(0, 7);
    res.json({ success: true, results: await Promise.all(names.map(check)) });
}));

module.exports = router;
