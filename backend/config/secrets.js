const crypto = require('crypto');

// The key that signs access tokens. Set it in the hosting settings or in
// backend/.env. Without it the server makes a random one on every start: still
// safe, and signed-in staff get a new token through their session cookie.
if (!process.env.JWT_SECRET) console.warn('JWT_SECRET is not set. Using a random key until the next restart.');

module.exports = { JWT_SECRET: process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex') };
