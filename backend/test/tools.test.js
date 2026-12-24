const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { isPublicAddress, publicFetch, readHostname, readUrl } = require('../lib/publicFetch');
const { visitorAddress } = require('../lib/visitorAddress');
const { CHECKS, judge } = require('../tools/siteCheck');
const { readListAnswer, robotsAllows } = require('../tools/controller');
const { readRecord } = require('../tools/registry');

test('private and special addresses are never public', () => {
    for (const a of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'nonsense']) {
        assert.equal(isPublicAddress(a), false, a);
    }
    for (const a of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '2606:4700::1111']) assert.equal(isPublicAddress(a), true, a);
});

test('web addresses that point inside are refused', () => {
    for (const u of ['http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://[::ffff:10.0.0.1]/', 'http://localhost/', 'http://printer/', 'file:///etc/passwd', 'ftp://example.com', 'https://user:pass@example.com', 'https://example.com:8080', '']) {
        assert.throws(() => readUrl(u), { isToolError: true }, u);
    }
    assert.equal(readUrl('example.com/a#b').href, 'https://example.com/a');
});

test('the check also runs on the address a name turns into', async () => {
    const server = http.createServer((req, res) => res.end('secret')).listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const url = new URL(`http://localhost:${server.address().port}/`);
    await assert.rejects(publicFetch(url), /isn’t on the public internet/);
    server.close();
});

test('domain names are read from whatever people paste', () => {
    assert.equal(readHostname(' HTTPS://Example.com/path?q=1 '), 'example.com');
    assert.equal(readHostname('shop.example.co.uk'), 'shop.example.co.uk');
    for (const bad of ['', 'example', '1.2.3.4', 'exa mple.com', 'a..com', '-a.com', "x.com'; DROP"]) assert.throws(() => readHostname(bad), undefined, bad);
});

const inDays = (days) => new Date(Date.now() + days * 86400000);
const nothing = { spf: null, dmarc: null, caa: null };

test('a well set up site passes everything', () => {
    const result = judge({
        certificate: { trusted: true, protocol: 'TLSv1.3', validTo: inDays(60) },
        secure: { headers: { 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=()' } },
        plain: { url: 'https://example.com/' },
        spf: ['v=spf1 -all'],
        dmarc: { record: 'v=DMARC1; p=reject', inherited: false },
        caa: [{ issue: 'letsencrypt.org' }]
    });
    assert.deepEqual(Object.keys(result).sort(), CHECKS.map((c) => c.id).sort());
    assert.ok(Object.values(result).every((v) => v === true), JSON.stringify(result));
});

test('missing protections are reported as missing', () => {
    const result = judge({ certificate: { trusted: false, protocol: 'TLSv1.1', validTo: inDays(3) }, secure: { headers: { 'strict-transport-security': 'max-age=0' } }, plain: { url: 'http://example.com/' }, ...nothing });
    assert.equal(result.https, true);
    for (const [id, value] of Object.entries(result)) if (id !== 'https') assert.equal(value, false, id);
});

test('what could not be asked is unknown, not missing', () => {
    const result = judge({ certificate: { trusted: true, protocol: 'TLSv1.3', validTo: inDays(60) } });
    for (const id of ['redirect', 'csp', 'hsts', 'referrer', 'spf', 'dmarc', 'dmarcEnforced', 'caa']) assert.equal(result[id], null, id);
});

test('a DMARC policy inherited from the main domain uses its subdomain rule', () => {
    const policy = (record, inherited) => judge({ dmarc: { record, inherited } }).dmarcEnforced;
    assert.equal(policy('v=DMARC1; p=reject; sp=none', true), false);
    assert.equal(policy('v=DMARC1; p=reject; sp=none', false), true);
    assert.equal(policy('v=DMARC1; p=none; rua=mailto:a@b.c', false), false);
});

test('robots.txt rules follow the standard', () => {
    const file = 'User-agent: *\nDisallow: /admin\nAllow: /admin/help\n\nUser-agent: Googlebot\nUser-agent: Bingbot\nDisallow: /*.pdf$\n';
    assert.equal(robotsAllows(file, '*', '/admin/users').allowed, false);
    assert.equal(robotsAllows(file, '*', '/admin/help').allowed, true);
    assert.equal(robotsAllows(file, 'Googlebot', '/admin').allowed, true);
    assert.equal(robotsAllows(file, 'Bingbot', '/a/b.pdf').allowed, false);
    assert.equal(robotsAllows(file, 'Bingbot', '/a/b.pdf?x').allowed, true);
    assert.equal(robotsAllows('', '*', '/').allowed, true);
});

test('a hostile robots.txt can’t freeze the server', () => {
    const started = Date.now();
    robotsAllows(`User-agent: *\nDisallow: /${'*a'.repeat(5000)}$`, '*', `/${'a'.repeat(499)}`);
    assert.ok(Date.now() - started < 500);
});

test('a blocklist that refuses to answer isn’t a listing', () => {
    assert.equal(readListAnswer(['127.0.0.4']), 'listed');
    assert.equal(readListAnswer(['127.255.255.254']), 'unknown');
    assert.equal(readListAnswer(['10.0.0.1']), 'unknown');
});

test('registry records are read, and gaps stay gaps', () => {
    const record = { events: [{ eventAction: 'registration', eventDate: '2020-01-01T00:00:00Z' }], entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]] }], secureDNS: { delegationSigned: false } };
    assert.equal(readRecord(record).registrar, 'Example Registrar');
    assert.equal(readRecord(record).expires, null);
    assert.equal(readRecord(undefined).signed, null);
});

test('only Render’s own proxy header is believed', () => {
    const req = { headers: { 'cf-connecting-ip': '8.8.8.8', 'x-forwarded-for': '9.9.9.9' }, socket: { remoteAddress: '::ffff:10.0.0.1' } };
    delete process.env.RENDER;
    assert.equal(visitorAddress(req), '10.0.0.1');
    process.env.RENDER = 'true';
    assert.equal(visitorAddress(req), '8.8.8.8');
    req.headers['cf-connecting-ip'] = '2606:4700:1:2:3::1';
    assert.equal(visitorAddress(req), '2606:4700:1:2::/64');
    delete process.env.RENDER;
});
