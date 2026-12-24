const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/secrets');

// Older accounts were saved as "super-admin", newer ones as "super_admin".
const sameRole = (role) => String(role || '').replace(/-/g, '_');
const isSuperAdmin = (user) => sameRole(user?.role) === 'super_admin';

function authenticateToken(req, res, next) {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) return res.status(401).json({ success: false, error: 'Sign in first.' });
    try {
        const claims = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
        // The token handed out between the password and the code only opens
        // the code step.
        if (claims.mfaRequired || !claims.id) return res.status(401).json({ success: false, error: 'Enter your sign-in code first.' });
        req.user = { id: claims.id, username: claims.username, role: claims.role };
        next();
    } catch {
        res.status(401).json({ success: false, error: 'Your session has ended. Sign in again.' });
    }
}

const requireRole = (...allowed) => (req, res, next) => {
    if (isSuperAdmin(req.user) || allowed.flat().map(sameRole).includes(sameRole(req.user?.role))) return next();
    res.status(403).json({ success: false, error: 'Your account can’t do this.' });
};

module.exports = { authenticateToken, isSuperAdmin, requireRole };
