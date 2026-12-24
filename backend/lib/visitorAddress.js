const net = require('net');

// Rate limits need the visitor's own address. Behind Render, req.ip is an
// address inside Render's network that changes between requests. Cloudflare
// sits in front of every Render service and sets CF-Connecting-IP itself, so
// a visitor can't choose its value. Anywhere else that header is ignored.
function visitorAddress(req) {
    const fromCloudflare = process.env.RENDER ? req.headers['cf-connecting-ip'] : null;
    const address = fromCloudflare && net.isIP(fromCloudflare) ? fromCloudflare : req.socket.remoteAddress || '';
    return shorten(address);
}

// One home or office usually holds a whole /64 of IPv6 addresses.
function shorten(address) {
    if (!net.isIPv6(address)) return address;
    if (address.startsWith('::ffff:')) return address.slice(7);
    const [head, tail] = address.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const zeros = address.includes('::') ? Array(8 - left.length - right.length).fill('0') : [];
    return [...left, ...zeros, ...right].slice(0, 4).join(':') + '::/64';
}

module.exports = { visitorAddress };
