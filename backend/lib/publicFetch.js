const dns = require('dns');
const http = require('http');
const https = require('https');
const net = require('net');
const tls = require('tls');

// The tools connect to addresses that visitors type in. Without a check, a
// visitor could point them at this server's own network. Every connection in
// this file refuses any address that isn't on the public internet. The check
// runs on the address the socket is about to use, so a name that changes its
// answer between two lookups can't get around it.

const blocked = new net.BlockList();
[
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
    ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
].forEach(([address, bits]) => blocked.addSubnet(address, bits, 'ipv4'));

const publicV6 = new net.BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
// Ranges inside 2000::/3 that can carry an IPv4 address or aren't routed.
const blockedV6 = new net.BlockList();
[['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]].forEach(([address, bits]) => blockedV6.addSubnet(address, bits, 'ipv6'));

function isPublicAddress(address) {
    if (net.isIPv4(address)) return !blocked.check(address, 'ipv4');
    if (net.isIPv6(address)) return publicV6.check(address, 'ipv6') && !blockedV6.check(address, 'ipv6');
    return false;
}

class ToolError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
        this.isToolError = true;
    }
}

const notPublic = () => new ToolError('That address isn’t on the public internet, so we can’t check it.');

// Drop-in replacement for dns.lookup.
function publicLookup(hostname, options, callback) {
    dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) return callback(err);
        if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) return callback(notPublic());
        if (options.all) return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
    });
}

const HOSTNAME = /^(?=.{4,253}$)([a-z0-9_]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

// Accepts "example.com", "https://example.com/page" and so on.
function readHostname(input) {
    const text = String(input || '').trim().toLowerCase();
    let host;
    try {
        host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(text) ? text : `https://${text}`).hostname.replace(/\.$/, '');
    } catch {
        host = '';
    }
    if (!HOSTNAME.test(host)) throw new ToolError('Enter a domain name, like example.com.');
    return host;
}

function readUrl(input) {
    const text = String(input || '').trim();
    let url;
    try {
        url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
        throw new ToolError('Enter a web address, like https://example.com.');
    }
    if (!['http:', 'https:'].includes(url.protocol)) throw new ToolError('Only http and https addresses can be checked.');
    if (url.username || url.password) throw new ToolError('Remove the username and password from the address.');
    if (url.port && !['80', '443'].includes(url.port)) throw new ToolError('Only the standard web ports can be checked.');
    const bare = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(bare)) {
        if (!isPublicAddress(bare)) throw notPublic();
    } else {
        readHostname(url.hostname);
    }
    url.hash = '';
    return url;
}

function requestOnce(url, { method = 'GET', headers = {}, timeout = 7000, maxBytes = 600000, anyCertificate = false } = {}) {
    return new Promise((resolve, reject) => {
        const secure = url.protocol === 'https:';
        const req = (secure ? https : http).request(url, {
            method,
            lookup: publicLookup,
            agent: false,
            rejectUnauthorized: !anyCertificate,
            headers: { 'User-Agent': 'SpectraOps-SiteCheck/1.0', Accept: '*/*', ...headers }
        });
        const timer = setTimeout(() => req.destroy(new ToolError('The site took too long to answer.', 504)), timeout);
        req.on('response', (res) => {
            const socket = res.socket;
            const connection = secure && socket.getProtocol ? { protocol: socket.getProtocol() } : null;
            const chunks = [];
            let size = 0;
            const finish = () => {
                clearTimeout(timer);
                resolve({
                    url: url.href,
                    status: res.statusCode,
                    headers: res.headers,
                    connection,
                    body: Buffer.concat(chunks).toString('utf8')
                });
                req.destroy();
            };
            res.on('data', (chunk) => {
                size += chunk.length;
                chunks.push(chunk);
                if (size >= maxBytes) finish();
            });
            res.on('end', finish);
            res.on('error', (err) => { clearTimeout(timer); reject(err); });
        });
        req.on('error', (err) => { clearTimeout(timer); reject(err); });
        req.end();
    });
}

// Follows redirects itself, so that every step goes through readUrl.
async function publicFetch(input, options = {}) {
    let url = input instanceof URL ? input : readUrl(input);
    const visited = [];
    for (let step = 0; step <= 5; step += 1) {
        const response = await requestOnce(url, options);
        visited.push(url.href);
        const next = response.headers.location;
        if (options.follow === false || !next || response.status < 300 || response.status > 399) {
            return { ...response, visited };
        }
        url = readUrl(new URL(next, url).href);
    }
    throw new ToolError('The site keeps redirecting in circles.', 502);
}

function readCertificate(host, timeout = 7000) {
    return new Promise((resolve, reject) => {
        // rejectUnauthorized is off so that a broken certificate can be
        // described. Nothing is sent over this connection.
        const socket = tls.connect({ host, port: 443, servername: host, lookup: publicLookup, rejectUnauthorized: false });
        socket.setTimeout(timeout, () => socket.destroy(new ToolError('The site took too long to answer.', 504)));
        socket.once('secureConnect', () => {
            const certificate = socket.getPeerCertificate();
            const result = {
                trusted: socket.authorized,
                problem: socket.authorizationError ? String(socket.authorizationError.code || socket.authorizationError) : null,
                protocol: socket.getProtocol(),
                issuer: certificate.issuer ? certificate.issuer.O || certificate.issuer.CN : null,
                subject: certificate.subject ? certificate.subject.CN : null,
                names: (certificate.subjectaltname || '').split(', ').map((n) => n.replace('DNS:', '')).filter(Boolean),
                validFrom: certificate.valid_from ? new Date(certificate.valid_from) : null,
                validTo: certificate.valid_to ? new Date(certificate.valid_to) : null
            };
            socket.destroy();
            if (!result.validTo) return reject(new ToolError('The site didn’t send a certificate.', 502));
            resolve(result);
        });
        socket.once('error', reject);
    });
}

function isPortOpen(host, port, timeout = 2000) {
    return new Promise((resolve, reject) => {
        const socket = net.connect({ host, port, lookup: publicLookup });
        socket.setTimeout(timeout);
        const end = (state) => { socket.destroy(); resolve(state); };
        socket.once('connect', () => end('open'));
        socket.once('timeout', () => end('no answer'));
        socket.once('error', (err) => {
            socket.destroy();
            if (err.isToolError || err.code === 'ENOTFOUND') return reject(err);
            resolve(err.code === 'ECONNREFUSED' ? 'closed' : 'no answer');
        });
    });
}

module.exports = { ToolError, isPortOpen, isPublicAddress, publicFetch, publicLookup, readCertificate, readHostname, readUrl };
