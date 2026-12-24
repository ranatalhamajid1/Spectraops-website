const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const qrcode = require('qrcode');
const speakeasy = require('speakeasy');
const db = require('../config/database');
const { JWT_SECRET } = require('../config/secrets');
const { InputError, route, text } = require('../lib/input');

const ACCESS_MINUTES = 15;
const SESSION_DAYS = 7;
const COOKIE = 'so_session';
// Compared against when the username doesn't exist, so that both answers take
// the same time and nobody can find out which usernames are real.
const NOBODY = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);

const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');
const publicUser = (user) => ({ id: user.id, username: user.username, fullName: user.full_name, role: user.role });

// The session key lives in a cookie that scripts can't read. The page only
// ever holds the short-lived access token, and only in memory.
const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER), path: '/api/auth' });

function readSession(req) {
    const pair = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
    const value = pair && pair.slice(COOKIE.length + 1);
    return value && /^[a-f0-9]{96}$/.test(value) ? value : null;
}

async function startSession(res, user) {
    const key = crypto.randomBytes(48).toString('hex');
    const ends = new Date(Date.now() + SESSION_DAYS * 86400000);
    await db.run('DELETE FROM refresh_tokens WHERE expires_at < ? OR revoked = 1', [new Date().toISOString()]);
    // Only a fingerprint is stored, so a copy of the database can't be used to sign in.
    await db.run('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)', [user.id, digest(key), ends.toISOString()]);
    res.cookie(COOKIE, key, { ...cookieOptions(), expires: ends });
    const accessToken = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: `${ACCESS_MINUTES}m` });
    return { success: true, accessToken, user: publicUser(user) };
}

const signedIn = (user) => db.run('UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);
const activeMfa = (userId) => db.get('SELECT * FROM user_mfa WHERE user_id = ? AND mfa_enabled = 1', [userId]);

// Returns the time step that the code belongs to, or null.
function matchCode(secret, code) {
    const result = speakeasy.totp.verifyDelta({ secret, encoding: 'base32', token: code, window: 1 });
    return result ? Math.floor(Date.now() / 30000) + result.delta : null;
}

const login = route(async (req, res) => {
    const username = text(req.body.username, 'Username', { max: 100, required: true });
    const password = req.body.password;
    if (typeof password !== 'string' || !password || password.length > 200) throw new InputError('Password is required.');

    const user = await db.get('SELECT * FROM admin_users WHERE username = ? AND is_active = 1', [username]);
    const matches = await bcrypt.compare(password, user ? user.password_hash : NOBODY);
    if (!user || !matches) return res.status(401).json({ success: false, error: 'That username and password don’t match.' });

    if (await activeMfa(user.id)) {
        const tempToken = jwt.sign({ userId: user.id, mfaRequired: true }, JWT_SECRET, { expiresIn: '5m' });
        return res.json({ success: true, mfaRequired: true, tempToken });
    }
    await signedIn(user);
    res.json(await startSession(res, user));
});

const verifyMfa = route(async (req, res) => {
    const code = (text(req.body.mfaToken, 'Code', { max: 20, required: true }) || '').replace(/[\s-]/g, '').toLowerCase();
    let claims;
    try {
        claims = jwt.verify(String(req.body.tempToken || ''), JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        claims = null;
    }
    if (!claims?.mfaRequired) return res.status(401).json({ success: false, error: 'That took too long. Enter your password again.' });

    const user = await db.get('SELECT * FROM admin_users WHERE id = ? AND is_active = 1', [claims.userId]);
    const mfa = user && await activeMfa(user.id);
    let accepted = false;
    if (mfa && /^\d{6}$/.test(code)) {
        // Each code works once. The condition in the update decides, so two
        // requests with the same code can't both get in.
        const step = matchCode(mfa.mfa_secret, code);
        if (step) accepted = (await db.run('UPDATE user_mfa SET last_step = ? WHERE id = ? AND (last_step IS NULL OR last_step < ?)', [step, mfa.id, step])).changes === 1;
    } else if (mfa && /^[a-f0-9]{10}$/.test(code)) {
        const left = JSON.parse(mfa.backup_codes || '[]');
        const rest = left.filter((hash) => hash !== digest(code));
        if (rest.length < left.length) accepted = (await db.run('UPDATE user_mfa SET backup_codes = ? WHERE id = ? AND backup_codes = ?', [JSON.stringify(rest), mfa.id, mfa.backup_codes])).changes === 1;
    }
    if (!accepted) return res.status(401).json({ success: false, error: 'That code isn’t right, or it was already used.' });
    await signedIn(user);
    res.json(await startSession(res, user));
});

// Swaps the session key for a new one each time, so a stolen copy stops working.
const refresh = route(async (req, res) => {
    const key = readSession(req);
    const session = key && await db.get('SELECT * FROM refresh_tokens WHERE token = ? AND revoked = 0 AND expires_at > ?', [digest(key), new Date().toISOString()]);
    const taken = session && (await db.run('UPDATE refresh_tokens SET revoked = 1 WHERE id = ? AND revoked = 0', [session.id])).changes === 1;
    const user = taken && await db.get('SELECT * FROM admin_users WHERE id = ? AND is_active = 1', [session.user_id]);
    if (!user) return res.status(401).json({ success: false, error: 'Sign in first.' });
    res.json(await startSession(res, user));
});

const logout = route(async (req, res) => {
    const key = readSession(req);
    if (key) await db.run('UPDATE refresh_tokens SET revoked = 1 WHERE token = ?', [digest(key)]);
    res.clearCookie(COOKIE, cookieOptions());
    res.json({ success: true });
});

const mfaStatus = route(async (req, res) => {
    const mfa = await activeMfa(req.user.id);
    res.json({ success: true, enabled: Boolean(mfa), backupCodesLeft: mfa ? JSON.parse(mfa.backup_codes || '[]').length : 0 });
});

const setupMfa = route(async (req, res) => {
    if (await activeMfa(req.user.id)) return res.status(409).json({ success: false, error: 'Two-step sign-in is already on. Turn it off first.' });
    const secret = speakeasy.generateSecret({ length: 20 }).base32;
    await db.run('DELETE FROM user_mfa WHERE user_id = ? AND mfa_enabled = 0', [req.user.id]);
    await db.run('INSERT INTO user_mfa (user_id, mfa_secret, mfa_enabled) VALUES (?, ?, 0)', [req.user.id, secret]);
    const address = speakeasy.otpauthURL({ secret, encoding: 'base32', label: `SpectraOps:${req.user.username}`, issuer: 'SpectraOps' });
    res.json({ success: true, secret, qrCode: await qrcode.toDataURL(address, { margin: 1, width: 220 }) });
});

const activateMfa = route(async (req, res) => {
    const code = text(req.body.mfaToken, 'Code', { max: 10, required: true }).replace(/\s/g, '');
    const pending = await db.get('SELECT * FROM user_mfa WHERE user_id = ? AND mfa_enabled = 0', [req.user.id]);
    if (!pending) return res.status(404).json({ success: false, error: 'Start the setup again.' });
    const step = matchCode(pending.mfa_secret, code);
    if (!step) throw new InputError('That code isn’t right. Wait for the next one and try again.');
    const backupCodes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex'));
    await db.run('UPDATE user_mfa SET mfa_enabled = 1, backup_codes = ?, last_step = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [JSON.stringify(backupCodes.map(digest)), step, pending.id]);
    res.json({ success: true, backupCodes });
});

const disableMfa = route(async (req, res) => {
    const user = await db.get('SELECT * FROM admin_users WHERE id = ?', [req.user.id]);
    const password = req.body.password;
    if (typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) throw new InputError('That password isn’t right.');
    await db.run('DELETE FROM user_mfa WHERE user_id = ?', [req.user.id]);
    res.json({ success: true });
});

module.exports = { activateMfa, disableMfa, login, logout, mfaStatus, refresh, setupMfa, verifyMfa };
