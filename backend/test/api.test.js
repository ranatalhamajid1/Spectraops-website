const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const jwt = require('jsonwebtoken');
const speakeasy = require('speakeasy');
const { start } = require('./helpers');

let app;
let admin;
before(async () => {
    app = await start({ JWT_SECRET: 'test-secret' });
    admin = (await app.login('admin', 'Test-only-Passw0rd')).body.accessToken;
});
after(() => app.stop());

const lead = { name: 'Sana', email: 'sana@example.com', message: 'Please test our app', source: 'home' };

test('only accounts with their own password are created', async () => {
    const rows = await app.db.all('SELECT username FROM admin_users ORDER BY username');
    assert.deepEqual(rows.map((r) => r.username), ['admin', 'hr']);
    assert.equal((await app.login('hr', 'Test-only-Passw0rd')).status, 401);
});

test('staff pages need a sign-in and the right role', async () => {
    for (const route of ['/crm/leads', '/crm/orders', '/users', '/status/overview', '/status/connections', '/careers/admin/applications', '/blog/admin', '/auth/mfa']) {
        assert.equal((await app.call(route)).status, 401, route);
        assert.equal((await app.call(route, { token: 'x.y.z' })).status, 401, route);
        assert.equal((await app.call(route, { token: admin })).status, 200, route);
    }
    const hr = (await app.login('hr', 'Test-only-Hr-Passw0rd')).body.accessToken;
    assert.equal((await app.call('/careers/admin/applications', { token: hr })).status, 200);
    for (const route of ['/crm/leads', '/crm/orders', '/users', '/users/1', '/blog/admin', '/status/connections']) assert.equal((await app.call(route, { token: hr })).status, 403, route);
    assert.equal((await app.call('/users', { token: hr, body: { username: 'x', email: 'x@x.co', password: 'Aa1!aaaaaaaaa', fullName: 'X', role: 'super_admin' } })).status, 403);
});

test('tokens signed another way are refused', async () => {
    const claims = { id: 1, username: 'admin', role: 'super_admin' };
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.`;
    for (const token of [unsigned, jwt.sign(claims, 'another-key'), jwt.sign({ userId: 1, mfaRequired: true }, 'test-secret')]) {
        assert.equal((await app.call('/crm/leads', { token })).status, 401);
    }
});

test('the session key is hidden from scripts, stored as a fingerprint and works once', async () => {
    const signIn = await app.login('admin', 'Test-only-Passw0rd');
    assert.match(signIn.setCookie, /HttpOnly/);
    assert.match(signIn.setCookie, /SameSite=Strict/);
    assert.equal(JSON.stringify(signIn.body).includes(signIn.cookie.split('=')[1]), false);
    assert.equal(await app.db.get('SELECT id FROM refresh_tokens WHERE token = ?', [signIn.cookie.split('=')[1]]), undefined);

    const [one, two] = await Promise.all([0, 1].map(() => app.call('/auth/refresh', { method: 'POST', cookie: signIn.cookie })));
    assert.deepEqual([one.status, two.status].sort(), [200, 401]);
    const next = one.status === 200 ? one : two;
    await app.call('/auth/logout', { method: 'POST', cookie: next.cookie });
    assert.equal((await app.call('/auth/refresh', { method: 'POST', cookie: next.cookie })).status, 401);
});

test('an enquiry is saved as typed, and visitors can’t set staff fields', async () => {
    const sent = await app.call('/crm/leads', { body: { ...lead, name: '<b>Sana</b>', status: 'converted', notes: 'x' } });
    assert.equal(sent.status, 201);
    const { leads } = (await app.call('/crm/leads', { token: admin })).body;
    const saved = leads.find((l) => `SO-${l.id}` === sent.body.reference);
    assert.equal(saved.name, '<b>Sana</b>');
    assert.equal(saved.status, 'new');
    assert.equal(saved.notes, null);
});

test('bad form values get a clear 400', async () => {
    for (const change of [{ email: 'nope' }, { name: '' }, { name: { a: 1 } }, { message: 'x'.repeat(5001) }, { source: 'other' }, { site: 'javascript:alert(1)' }]) {
        const { status, body } = await app.call('/crm/leads', { body: { ...lead, ...change } });
        assert.equal(status, 400, JSON.stringify(change).slice(0, 60));
        assert.ok(body.error.length > 5);
    }
    assert.equal((await app.call('/crm/leads', { method: 'POST', headers: { 'Content-Type': 'text/plain' } })).status, 400);
});

test('the server sets the price, whatever the request says', async () => {
    const request = { type: 'ltd', name: 'Ali', email: 'ali@example.com', companyName: 'Ali Ltd', extras: ['Stripe', 'Stripe'], amount: 1, paymentStatus: 'paid' };
    const sent = await app.call('/crm/formation', { body: request });
    assert.equal(sent.body.amount, 99);
    const { orders } = (await app.call('/crm/orders', { token: admin })).body;
    assert.equal(orders[0].amount, 99);
    assert.equal(orders[0].payment_status, 'unpaid');
    assert.equal((await app.call('/crm/orders', { body: { orderType: 'llc', amount: 9999, paymentStatus: 'paid' } })).status, 401);
    assert.equal((await app.call('/crm/formation', { body: { ...request, type: 'constructor' } })).status, 400);
    assert.equal((await app.call('/crm/formation', { body: { ...request, extras: ['Anything'] } })).status, 400);
});

test('people can apply for an open job with a link to their CV', async () => {
    const job = { title: 'Penetration tester', department: 'Security', description: 'Test things.' };
    const { id } = (await app.call('/careers/admin/jobs', { token: admin, body: job })).body;
    assert.equal((await app.call('/careers/jobs')).body.jobs.length, 1);
    const application = { jobId: id, name: 'Bilal', email: 'bilal@example.com', resumeUrl: 'https://example.com/cv.pdf' };
    assert.equal((await app.call('/careers/apply', { body: application })).status, 201);
    assert.equal((await app.call('/careers/apply', { body: { ...application, resumeUrl: 'javascript:alert(1)' } })).status, 400);
    await app.call(`/careers/admin/jobs/${id}/open`, { method: 'PUT', token: admin, body: { open: false } });
    assert.equal((await app.call('/careers/apply', { body: application })).status, 404);
});

test('drafts stay private until they’re published', async () => {
    const { id, slug } = (await app.call('/blog/admin', { token: admin, body: { title: 'Hello, World!', content: 'Text' } })).body;
    assert.equal(slug, 'hello-world');
    assert.equal((await app.call(`/blog/post/${slug}`)).status, 404);
    await app.call(`/blog/admin/${id}`, { method: 'PUT', token: admin, body: { title: 'Hello, World!', content: 'Text', status: 'published' } });
    assert.equal((await app.call(`/blog/post/${slug}`)).status, 200);
    assert.equal((await app.call('/blog/admin', { token: admin, body: { title: 'Hello World', content: 'Text' } })).status, 400);
});

test('tools without a data source say so and never make up a result', async () => {
    const off = [['/tools/email-breach', { email: 'a@example.com' }], ['/tools/link-scan', { url: 'https://example.com' }], ['/tools/file-scan', { fileHash: 'a'.repeat(64) }], ['/tools/ip-reputation', { ip: '8.8.8.8' }]];
    for (const [route, body] of off) {
        const answer = await app.call(route, { body });
        assert.equal(answer.status, 503, route);
        assert.equal('verdict' in answer.body, false);
    }
    assert.equal((await app.call('/tools')).body.switchedOff.length, 4);
});

test('tools refuse inside addresses, and port scans need permission', async () => {
    for (const body of [{ url: 'http://169.254.169.254/latest/meta-data' }, { url: 'http://127.0.0.1:3000' }]) assert.equal((await app.call('/tools/headers', { body })).status, 400);
    assert.match((await app.call('/tools/ports', { body: { domain: 'example.com' } })).body.error, /permission/);
});

test('responses carry strict headers and other sites get no access', async () => {
    const { headers } = await app.call('/health', { headers: { Origin: 'https://evil.onrender.com' } });
    const csp = headers.get('content-security-policy');
    assert.doesNotMatch(csp, /unsafe/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(headers.get('access-control-allow-origin'), null);
    assert.equal(headers.get('x-powered-by'), null);
});

test('source files and unknown API addresses aren’t served', async () => {
    assert.equal((await app.call('/nothing')).status, 404);
    for (const file of ['/src/main.tsx', '/package.json', '/vite.config.ts']) {
        const text = await (await fetch(app.base + file)).text();
        assert.doesNotMatch(text, /import |"dependencies"/, file);
    }
});

test('a page that shares its name with a folder opens without a redirect', async () => {
    const response = await fetch(`${app.base}/team`, { redirect: 'manual' });
    assert.notEqual(response.status, 301);
});

test('a new password ends that person’s sessions', async () => {
    const { cookie, body } = await app.login('hr', 'Test-only-Hr-Passw0rd');
    assert.equal((await app.call(`/users/${body.user.id}`, { method: 'PUT', token: body.accessToken, body: { role: 'super_admin' } })).status, 400);
    assert.equal((await app.call(`/users/${body.user.id}`, { method: 'PUT', token: body.accessToken, body: { password: 'Another-Passw0rd-1' } })).status, 200);
    assert.equal((await app.call('/auth/refresh', { method: 'POST', cookie })).status, 401);
});

test('two-step sign-in: each code and each backup code works once', async () => {
    const { secret } = (await app.call('/auth/setup-mfa', { method: 'POST', token: admin })).body;
    const code = (steps) => speakeasy.totp({ secret, encoding: 'base32', time: Date.now() / 1000 + steps * 30 });
    const { backupCodes } = (await app.call('/auth/activate-mfa', { token: admin, body: { mfaToken: code(-1) } })).body;
    assert.equal(backupCodes.length, 8);

    const passwordStep = async () => {
        const { body, setCookie } = await app.login('admin', 'Test-only-Passw0rd');
        assert.equal(body.mfaRequired, true);
        assert.equal(body.accessToken, undefined);
        assert.equal(setCookie, null);
        return body.tempToken;
    };
    const enter = async (mfaToken) => (await app.call('/auth/verify-mfa', { body: { tempToken: await passwordStep(), mfaToken } })).status;

    const now = code(0);
    assert.deepEqual((await Promise.all([enter(now), enter(now)])).sort(), [200, 401]);
    assert.equal(await enter('000000'), 401);
    assert.deepEqual((await Promise.all([enter(backupCodes[0]), enter(backupCodes[0])])).sort(), [200, 401]);
    assert.equal(await enter(backupCodes[1].toUpperCase()), 200);
    assert.equal((await app.call('/auth/mfa', { token: admin })).body.backupCodesLeft, 6);
    assert.equal((await app.call('/auth/setup-mfa', { method: 'POST', token: admin })).status, 409);
    assert.equal((await app.call('/auth/disable-mfa', { token: admin, body: { password: 'wrong' } })).status, 400);
    assert.equal((await app.call('/auth/disable-mfa', { token: admin, body: { password: 'Test-only-Passw0rd' } })).status, 200);
});
