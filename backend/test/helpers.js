const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Every test file gets its own empty database and its own port.
async function start(env = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spectraops-test-'));
    Object.assign(process.env, {
        DATABASE_PATH: path.join(dir, 'test.db'),
        ADMIN_PASSWORD: 'Test-only-Passw0rd',
        HR_PASSWORD: 'Test-only-Hr-Passw0rd',
        RATE_LIMIT_OVERRIDE: '1000',
        ...env
    });
    if (env.RATE_LIMIT_OVERRIDE === '') delete process.env.RATE_LIMIT_OVERRIDE;
    for (const key of ['RESEND_API_KEY', 'SMTP_USER', 'TURNSTILE_SECRET_KEY', 'HIBP_API_KEY', 'VIRUSTOTAL_API_KEY', 'ABUSEIPDB_API_KEY', 'RENDER']) if (!(key in env)) delete process.env[key];
    const db = require('../config/database');
    if (db.dbPath !== process.env.DATABASE_PATH) throw new Error('Something loaded the database before start(). The test would write to the real one.');
    await db.initialize();
    const server = require('../app').listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;

    async function call(route, { method, body, token, cookie, headers = {} } = {}) {
        const response = await fetch(`${base}/api${route}`, {
            method: method || (body ? 'POST' : 'GET'),
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
            body: body ? JSON.stringify(body) : undefined
        });
        const setCookie = response.headers.get('set-cookie');
        return { status: response.status, headers: response.headers, setCookie, cookie: setCookie?.split(';')[0], body: await response.json().catch(() => null) };
    }
    const login = (username, password) => call('/auth/login', { body: { username, password } });
    const stop = async () => {
        server.closeAllConnections();
        server.close();
        db.db.close();
        fs.rmSync(dir, { recursive: true, force: true });
    };
    return { base, call, db, login, stop };
}

module.exports = { start };
