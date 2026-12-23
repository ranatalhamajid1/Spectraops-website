const crypto = require('crypto');

// The keys that sign login tokens. Set them in the hosting settings or in
// backend/.env. Without them the server makes a random key on every start:
// still safe, but everyone has to log in again after a restart.
function secret(name) {
    if (process.env[name]) return process.env[name];
    console.warn(`⚠️ ${name} is not set. Using a random key until the next restart.`);
    return crypto.randomBytes(48).toString('hex');
}

module.exports = {
    JWT_SECRET: secret('JWT_SECRET'),
    JWT_REFRESH_SECRET: secret('JWT_REFRESH_SECRET')
};
