const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { start } = require('./helpers');

let app;
before(async () => { app = await start({ RATE_LIMIT_OVERRIDE: '', TURNSTILE_SECRET_KEY: 'test', RENDER: 'true' }); });
after(() => app.stop());

const from = (ip, extra = {}) => ({ 'CF-Connecting-IP': ip, ...extra });

test('password guessing stops after 5 tries, and a made-up address header doesn’t reset it', async () => {
    const guess = (n) => app.call('/auth/login', { body: { username: 'admin', password: `wrong-${n}` }, headers: from('8.8.4.4', { 'X-Forwarded-For': `9.9.9.${n}` }) });
    const statuses = [];
    for (let n = 0; n < 7; n += 1) statuses.push((await guess(n)).status);
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429, 429]);
    // Someone else isn't locked out with them.
    assert.equal((await app.call('/auth/login', { body: { username: 'admin', password: 'Test-only-Passw0rd' }, headers: from('8.8.4.5') })).status, 200);
});

test('forms are limited, and need the human check when it’s connected', async () => {
    const send = () => app.call('/crm/leads', { body: { name: 'A', email: 'a@example.com', message: 'Hi', source: 'home' }, headers: from('1.0.0.1') });
    const first = await send();
    assert.equal(first.status, 400);
    assert.match(first.body.error, /human/);
    const statuses = [];
    for (let n = 0; n < 9; n += 1) statuses.push((await send()).status);
    assert.equal(statuses.at(-1), 429);
});

test('on Render the session cookie only travels over HTTPS', async () => {
    const { setCookie } = await app.call('/auth/login', { body: { username: 'admin', password: 'Test-only-Passw0rd' }, headers: from('8.8.4.6') });
    assert.match(setCookie, /Secure/);
});
