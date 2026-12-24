const dns = require('dns');

// Node reads the computer's DNS servers itself. On some Windows setups it only
// finds 127.0.0.1, where nothing answers, so fall back to public servers there.
const resolver = new dns.promises.Resolver({ timeout: 3000, tries: 2 });
const configured = (process.env.DNS_SERVERS || '').split(',').map((s) => s.trim()).filter(Boolean);
const loopbackOnly = dns.getServers().every((s) => s === '::1' || s.startsWith('127.'));
if (configured.length) resolver.setServers(configured);
else if (loopbackOnly) resolver.setServers(['1.1.1.1', '8.8.8.8']);

module.exports = resolver;
