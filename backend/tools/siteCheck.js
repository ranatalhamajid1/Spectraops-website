const dns = require('../lib/resolver');
const { ToolError, publicFetch, readCertificate } = require('../lib/publicFetch');

// The checks behind the lock on the home page. They only read what a site
// already sends to every visitor, plus its public DNS records.
// Each one is a pin, in this order.
const CHECKS = [
    { id: 'https', group: 'connection', name: 'HTTPS works', fix: 'Install a certificate so visitors reach the site over HTTPS.' },
    { id: 'certificate', group: 'connection', name: 'Trusted certificate', fix: 'Replace the certificate with one that browsers trust and that matches this name.' },
    { id: 'expiry', group: 'connection', name: 'Certificate has 14 days or more left', fix: 'Renew the certificate now and turn on automatic renewal.' },
    { id: 'tls', group: 'connection', name: 'TLS 1.2 or newer', fix: 'Turn off TLS 1.0 and 1.1 on the server.' },
    { id: 'redirect', group: 'connection', name: 'HTTP sends visitors to HTTPS', fix: 'Redirect every http:// address to https://.' },
    { id: 'hsts', group: 'browser', name: 'Browsers are told to always use HTTPS', fix: 'Send a Strict-Transport-Security header.' },
    { id: 'csp', group: 'browser', name: 'Content security policy', fix: 'Send a Content-Security-Policy header that lists where scripts may come from.' },
    { id: 'framing', group: 'browser', name: 'Can’t be hidden inside another site', fix: 'Send X-Frame-Options, or frame-ancestors in the content security policy.' },
    { id: 'nosniff', group: 'browser', name: 'File types can’t be guessed', fix: 'Send X-Content-Type-Options: nosniff.' },
    { id: 'referrer', group: 'browser', name: 'Page addresses stay private', fix: 'Send a Referrer-Policy header.' },
    { id: 'permissions', group: 'browser', name: 'Camera, microphone and location are limited', fix: 'Send a Permissions-Policy header that turns off what the site doesn’t use.' },
    { id: 'spf', group: 'email', name: 'Lists who may send its email (SPF)', fix: 'Publish an SPF record that names your mail servers.' },
    { id: 'dmarc', group: 'email', name: 'Has a rule for forged email (DMARC)', fix: 'Publish a DMARC record at _dmarc.' },
    { id: 'dmarcEnforced', group: 'email', name: 'Forged email is blocked', fix: 'Move the DMARC policy from “none” to “quarantine” or “reject”.' },
    { id: 'caa', group: 'email', name: 'Limits who can issue its certificates (CAA)', fix: 'Publish a CAA record that names your certificate provider.' }
];

const GONE = new Set(['ENOTFOUND', 'ENODATA']);

// null means the record isn't there, undefined means DNS didn't answer.
async function lookup(kind, name) {
    try {
        return await dns[kind](name);
    } catch (err) {
        return GONE.has(err.code) ? null : undefined;
    }
}

const joinTxt = (records) => (records ? records.map((parts) => parts.join('')) : records);

// A CAA or DMARC rule on example.com also covers shop.example.com.
function parents(host) {
    const labels = host.split('.');
    return labels.slice(0, -1).map((_, i) => labels.slice(i).join('.'));
}

async function firstFound(kind, names) {
    let unanswered = false;
    for (const name of names) {
        const found = await lookup(kind, name);
        if (found && found.length) return found;
        if (found === undefined) unanswered = true;
    }
    return unanswered ? undefined : null;
}

async function findDmarc(host) {
    let unanswered = false;
    for (const name of parents(host)) {
        const records = joinTxt(await lookup('resolveTxt', `_dmarc.${name}`));
        if (records === undefined) unanswered = true;
        const record = (records || []).find((r) => /^v=DMARC1\b/i.test(r));
        if (record) return { record, inherited: name !== host };
    }
    return unanswered ? undefined : null;
}

function readDmarcPolicy(found) {
    if (!found) return found;
    const tag = (name) => (found.record.match(new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*([a-z]+)`, 'i')) || [])[1]?.toLowerCase();
    return (found.inherited && tag('sp')) || tag('p') || 'none';
}

// Pure, so the tests can feed it made-up answers.
function judge({ certificate, secure, plain, spf, dmarc, caa }) {
    const days = certificate ? Math.floor((certificate.validTo - Date.now()) / 86400000) : null;
    const headers = secure ? secure.headers : null;
    const csp = headers ? [headers['content-security-policy']].flat().filter(Boolean).join(';') : '';
    const has = (name) => (headers ? Boolean(headers[name]) : null);
    const hstsAge = headers && /max-age\s*=\s*"?(\d+)/i.exec(headers['strict-transport-security'] || '');
    const policy = readDmarcPolicy(dmarc);
    const known = (value, test) => (value === undefined ? null : Boolean(value && test(value)));

    return {
        https: Boolean(certificate),
        certificate: certificate ? certificate.trusted : null,
        expiry: certificate ? days >= 14 : null,
        tls: certificate ? /^TLSv1\.[23]$/.test(certificate.protocol) : null,
        redirect: plain === undefined ? null : plain === null ? true : plain.url.startsWith('https:'),
        hsts: headers ? Boolean(hstsAge && Number(hstsAge[1]) > 0) : null,
        csp: headers ? Boolean(csp) : null,
        framing: headers ? Boolean(headers['x-frame-options']) || /frame-ancestors/i.test(csp) : null,
        nosniff: headers ? /nosniff/i.test(headers['x-content-type-options'] || '') : null,
        referrer: has('referrer-policy'),
        permissions: has('permissions-policy'),
        spf: known(spf, (records) => records.some((r) => /^v=spf1(\s|$)/i.test(r))),
        dmarc: known(dmarc, () => true),
        dmarcEnforced: known(dmarc, () => ['quarantine', 'reject'].includes(policy)),
        caa: known(caa, (records) => records.length > 0)
    };
}

async function checkSite(host) {
    const settle = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));
    // A site with a bad certificate still has headers worth reading, and the
    // certificate is judged on its own.
    const look = { maxBytes: 1, anyCertificate: true };
    const [certificate, secure, plain, spf, dmarc, caa] = await Promise.all([
        settle(readCertificate(host)),
        settle(publicFetch(`https://${host}/`, look)),
        settle(publicFetch(`http://${host}/`, look)),
        lookup('resolveTxt', host).then(joinTxt),
        findDmarc(host),
        firstFound('resolveCaa', parents(host))
    ]);

    for (const { error } of [certificate, secure, plain]) {
        if (error?.isToolError && error.status === 400) throw error;
    }
    if (certificate.error && secure.error && plain.error) {
        const missing = [certificate, secure, plain].some((r) => r.error.code === 'ENOTFOUND');
        throw new ToolError(missing ? `We couldn’t find ${host}. Check the spelling.` : `${host} didn’t answer. It may be down, or blocking us.`, missing ? 404 : 504);
    }

    // A closed port 80 is as good as a redirect. A port 80 that only failed to
    // answer in time tells us nothing.
    const closed = plain.error && plain.error.code === 'ECONNREFUSED';
    const results = judge({
        certificate: certificate.value,
        secure: secure.value,
        plain: plain.value || (closed ? null : undefined),
        spf,
        dmarc,
        caa
    });

    const checks = CHECKS.map(({ fix, ...check }) => {
        const passed = results[check.id];
        return { ...check, passed, fix: passed === false ? fix : null };
    });
    return {
        domain: host,
        checkedAt: new Date().toISOString(),
        checks,
        passed: checks.filter((c) => c.passed === true).length,
        missing: checks.filter((c) => c.passed === false).length,
        unknown: checks.filter((c) => c.passed === null).length
    };
}

module.exports = { CHECKS, checkSite, judge };
