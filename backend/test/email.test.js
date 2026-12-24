const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const { start } = require('./helpers');

// Stands in for Resend. Everything else goes to the real fetch.
const realFetch = globalThis.fetch;
let app, admin, hr, answers, sent, OFFICE, buildMessage, send;
const answer = (status, body = {}) => () => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.resend.com/')) return realFetch(url, options);
    sent.push({ url, ...options, body: JSON.parse(options.body) });
    return (answers.shift() || answer(200, { id: 'x' }))();
};
const mail = { subject: 'New enquiry', replyTo: 'visitor@example.com', rows: [['Message', 'Hello']] };

before(async () => {
    app = await start({ RESEND_API_KEY: 're_test' });
    ({ OFFICE, buildMessage, send } = require('../services/emailService'));
    admin = (await app.login('admin', 'Test-only-Passw0rd')).body.accessToken;
    hr = (await app.login('hr', 'Test-only-Hr-Passw0rd')).body.accessToken;
});
beforeEach(() => { answers = []; sent = []; process.env.RESEND_API_KEY = 're_test'; delete process.env.MAIL_FROM; });
after(async () => { globalThis.fetch = realFetch; await app.stop(); });

test('what a visitor typed can’t add HTML or headers to our email', () => {
    const message = buildMessage({ subject: 'Hi\r\nBcc: all@example.com', replyTo: 'a@example.com', rows: [['Name', '<img src=x onerror=alert(1)>'], ['Company', null], ['Message', 'one\ntwo']] });
    assert.equal(message.subject, 'Hi Bcc: all@example.com');
    assert.match(message.html, /&lt;img src=x/);
    assert.doesNotMatch(message.html, /<img|Company/);
    assert.match(message.html, /one<br>two/);
});

test('an email goes to the office over HTTPS', async () => {
    await send(mail, 1);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, 'https://api.resend.com/emails');
    assert.equal(sent[0].headers.Authorization, 'Bearer re_test');
    assert.deepEqual(sent[0].body.to, [OFFICE]);
    assert.equal(sent[0].body.reply_to, 'visitor@example.com');
    assert.match(sent[0].body.from, /onboarding@resend\.dev/);
    process.env.MAIL_FROM = 'SpectraOps <hello@example.com>';
    await send(mail, 1);
    assert.equal(sent[1].body.from, 'SpectraOps <hello@example.com>');
});

test('a hiccup is tried again with the same key, so it can’t arrive twice', async () => {
    answers = [answer(500), () => { throw new TypeError('fetch failed'); }];
    await send(mail, 1);
    assert.equal(sent.length, 3);
    assert.equal(new Set(sent.map((s) => s.headers['Idempotency-Key'])).size, 1);
    await send(mail, 1);
    assert.notEqual(sent[3].headers['Idempotency-Key'], sent[0].headers['Idempotency-Key']);
});

test('it gives up after three tries, and at once when trying again won’t help', async () => {
    answers = [answer(503), answer(429, { name: 'rate_limit_exceeded' }), answer(503)];
    await assert.rejects(send(mail, 1), /Resend answered 503/);
    assert.equal(sent.length, 3);
    for (const [status, body, reason] of [
        [401, { message: 'API key is invalid' }, /RESEND_API_KEY/],
        [403, { message: 'You can only send testing emails to your own email address (someone@example.com).' }, new RegExp(OFFICE)],
        [429, { name: 'daily_quota_exceeded' }, /limit/],
        [422, { message: 'Bad\nfield' }, /422: Bad field/]
    ]) {
        sent = [];
        answers = [answer(status, body)];
        await assert.rejects(send(mail, 1), (err) => reason.test(err.message) && !err.message.includes('re_test'));
        assert.equal(sent.length, 1, String(status));
    }
});

test('an enquiry is saved and emailed, and a mail problem never reaches the visitor', async () => {
    const enquiry = { name: 'Sana', email: 'sana@example.com', subject: 'Audit', message: 'Please check our site.', source: 'home' };
    const wait = async (done) => { for (let i = 0; i < 100 && !(await done()); i++) await new Promise((r) => setTimeout(r, 20)); };
    assert.equal((await app.call('/crm/leads', { body: enquiry })).status, 201);
    await wait(async () => (await app.db.get("SELECT COUNT(*) AS n FROM email_notifications WHERE status = 'sent'")).n);
    assert.match(sent[0].body.text, /Please check our site\./);
    answers = [answer(401, { message: 'API key is invalid' })];
    assert.equal((await app.call('/crm/leads', { body: enquiry })).status, 201);
    let state;
    await wait(async () => (state = (await app.call('/status/connections', { token: admin })).body).failedEmails);
    assert.equal(state.failedEmails, 1);
    assert.match(state.lastProblem, /RESEND_API_KEY/);
    assert.equal(state.connections[0].on, true);
    assert.doesNotMatch(JSON.stringify(state), /re_test/);
    assert.equal((await app.db.get('SELECT COUNT(*) AS n FROM crm_leads')).n, 2);
});

test('only an admin can send a test email, and sees why it failed', async () => {
    const route = '/status/connections/test-email';
    assert.equal((await app.call(route, { method: 'POST' })).status, 401);
    assert.equal((await app.call(route, { method: 'POST', token: hr })).status, 403);
    assert.equal(sent.length, 0);
    assert.equal((await app.call(route, { method: 'POST', token: admin })).status, 200);
    answers = [answer(403, { message: 'You can only send testing emails to your own email address (x@example.com).' })];
    const refused = await app.call(route, { method: 'POST', token: admin });
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, /Make the account with/);
    delete process.env.RESEND_API_KEY;
    assert.match((await app.call(route, { method: 'POST', token: admin })).body.error, /isn’t set up/);
});
