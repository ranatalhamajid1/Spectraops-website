const rateLimit = require('express-rate-limit');
const { visitorAddress } = require('./visitorAddress');

const limit = ({ minutes, max, message, onlyFailures = false }) => rateLimit({
    windowMs: minutes * 60 * 1000,
    limit: Number(process.env.RATE_LIMIT_OVERRIDE) || max,
    keyGenerator: visitorAddress,
    skipSuccessfulRequests: onlyFailures,
    standardHeaders: true,
    legacyHeaders: false,
    // The addresses are already shortened by visitorAddress.
    validate: { keyGeneratorIpFallback: false },
    message: { success: false, error: message }
});

module.exports = { limit };
