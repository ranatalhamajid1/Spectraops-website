const dns = require('../lib/resolver');
const net = require('net');
const db = require('../config/database');
const { text, email, route, InputError } = require('../lib/input');
const { ToolError, isPortOpen, isPublicAddress, publicFetch, readCertificate, readHostname, readUrl } = require('../lib/publicFetch');
const { checkSite } = require('./siteCheck');
const { askRegistry, readRecord } = require('./registry');

// Every tool answers in the same shape:
//   { success, verdict: 'good' | 'bad' | 'info', message, rows: [{ label, value, state? }], note? }
// If a source can't be reached the tool says so. It never fills in a result.

const KEYS = { breach: 'HIBP_API_KEY', virustotal: 'VIRUSTOTAL_API_KEY', abuseipdb: 'ABUSEIPDB_API_KEY' };
const hasKey = (name) => Boolean(process.env[KEYS[name]]);

function needKey(name) {
    if (!hasKey(name)) throw new ToolError('This tool is switched off right now. It needs a paid data source that isn’t connected.', 503);
    return process.env[KEYS[name]];
}

const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : 'Not given');
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function explain(err) {
    if (err.isToolError || err.isInputError) return err;
    if (err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN') return new ToolError('We couldn’t find that address. Check the spelling.', 404);
    if (err.code === 'ECONNREFUSED') return new ToolError('The site refused the connection.', 502);
    if (['ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE'].includes(err.code)) return new ToolError('The site dropped the connection.', 502);
    if (/CERT|SSL|TLS|ALTNAME|SELF_SIGNED|LEAF_SIGNATURE|ISSUER/i.test(err.code || '')) return new ToolError('The site’s certificate isn’t valid. Try the certificate tool to see why.', 502);
    return err;
}

// Records that a tool ran, not who ran it or what they typed.
const tool = (name, handler) => route(async (req, res) => {
    const started = Date.now();
    let failure = null;
    try {
        const answer = await handler(req);
        res.json({ success: true, ...answer });
    } catch (err) {
        failure = explain(err);
        throw failure;
    } finally {
        db.run(
            'INSERT INTO security_tool_usage (tool_name, input_data_hash, success, processing_time_ms) VALUES (?, ?, ?, ?)',
            [name, '', failure ? 0 : 1, Date.now() - started]
        ).catch((err) => console.error('Tool use was not recorded:', err.message));
    }
});

async function askService(name, url, headers) {
    const response = await publicFetch(url, { headers, follow: false });
    if (response.status === 404) return null;
    if (response.status === 429) throw new ToolError(`${name} is busy. Try again in a minute.`, 503);
    if (response.status !== 200) throw new ToolError(`${name} didn’t give an answer. Try again later.`, 502);
    return JSON.parse(response.body);
}

const site = tool('site_check', async (req) => ({ result: await checkSite(readHostname(req.body.domain)) }));

const emailBreach = tool('email_breach', async (req) => {
    const key = needKey('breach');
    const address = email(req.body.email);
    const breaches = await askService('Have I Been Pwned', `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(address)}?truncateResponse=false`, { 'hibp-api-key': key });
    if (!breaches) return { verdict: 'good', message: 'This address isn’t in any breach that Have I Been Pwned knows about.', rows: [] };
    return {
        verdict: 'bad',
        message: `This address is in ${plural(breaches.length, 'known breach', 'known breaches')}.`,
        rows: breaches.map((b) => ({ label: b.Title, value: `${b.BreachDate}: ${b.DataClasses.join(', ').toLowerCase()}`, state: 'bad' })),
        note: 'Change the password anywhere you used it with this address, and turn on two-step sign-in.'
    };
});

function readScan(stats, thing) {
    const flagged = stats.malicious + stats.suspicious;
    const total = Object.values(stats).reduce((sum, n) => sum + n, 0);
    return {
        verdict: flagged ? 'bad' : 'good',
        message: flagged ? `${flagged} of ${total} scanners flagged this ${thing}.` : `None of the ${total} scanners flagged this ${thing}.`,
        rows: [
            { label: 'Malicious', value: String(stats.malicious), state: stats.malicious ? 'bad' : 'good' },
            { label: 'Suspicious', value: String(stats.suspicious), state: stats.suspicious ? 'bad' : 'good' },
            { label: 'Harmless', value: String(stats.harmless) },
            { label: 'No opinion', value: String(stats.undetected) }
        ]
    };
}

const urlScan = tool('url_scan', async (req) => {
    const key = needKey('virustotal');
    const id = Buffer.from(readUrl(req.body.url).href).toString('base64url');
    const report = await askService('VirusTotal', `https://www.virustotal.com/api/v3/urls/${id}`, { 'x-apikey': key });
    if (!report) return { verdict: 'info', message: 'VirusTotal has never seen this link, so nobody can say yet if it’s safe.', rows: [] };
    return readScan(report.data.attributes.last_analysis_stats, 'link');
});

const fileScan = tool('file_scan', async (req) => {
    const key = needKey('virustotal');
    const hash = text(req.body.fileHash, 'File fingerprint', { max: 64, required: true }).toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new InputError('The file fingerprint must be a SHA-256 hash.');
    const report = await askService('VirusTotal', `https://www.virustotal.com/api/v3/files/${hash}`, { 'x-apikey': key });
    if (!report) return { verdict: 'info', message: 'VirusTotal has never seen this file. That doesn’t mean it’s safe.', rows: [] };
    return readScan(report.data.attributes.last_analysis_stats, 'file');
});

function readPublicIp(value) {
    const ip = text(value, 'IP address', { max: 45, required: true });
    if (!net.isIP(ip)) throw new InputError('Enter an IP address, like 8.8.8.8.');
    if (!isPublicAddress(ip)) throw new ToolError('That address isn’t on the public internet, so we can’t check it.');
    return ip;
}

const ipReputation = tool('ip_reputation', async (req) => {
    const key = needKey('abuseipdb');
    const ip = readPublicIp(req.body.ip);
    const report = await askService('AbuseIPDB', `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`, { Key: key, Accept: 'application/json' });
    const data = report.data;
    return {
        verdict: data.abuseConfidenceScore >= 25 ? 'bad' : 'good',
        message: data.totalReports ? `${plural(data.totalReports, 'abuse report')} in the last 90 days.` : 'No abuse reports in the last 90 days.',
        rows: [
            { label: 'Abuse score', value: `${data.abuseConfidenceScore} out of 100` },
            { label: 'Provider', value: data.isp || 'Not given' },
            { label: 'Country', value: data.countryCode || 'Not given' }
        ]
    };
});

const certificate = tool('ssl_check', async (req) => {
    const host = readHostname(req.body.domain);
    const cert = await readCertificate(host);
    const days = Math.floor((cert.validTo - Date.now()) / 86400000);
    const good = cert.trusted && days >= 14;
    return {
        verdict: good ? 'good' : 'bad',
        message: !cert.trusted ? 'Browsers won’t trust this certificate.' : days >= 0 ? `The certificate is valid for ${plural(days, 'more day')}.` : 'The certificate has expired.',
        rows: [
            { label: 'Trusted by browsers', value: cert.trusted ? 'Yes' : `No (${cert.problem})`, state: cert.trusted ? 'good' : 'bad' },
            { label: 'Issued by', value: cert.issuer || 'Not given' },
            { label: 'Starts', value: day(cert.validFrom) },
            { label: 'Ends', value: day(cert.validTo), state: days >= 14 ? 'good' : 'bad' },
            { label: 'Connection', value: (cert.protocol || 'Unknown').replace('v', ' ') },
            { label: 'Covers', value: cert.names.slice(0, 20).join(', ') || cert.subject || 'Not given' }
        ]
    };
});

const dnsRecords = tool('dns_lookup', async (req) => {
    const host = readHostname(req.body.domain);
    const kinds = [['A', 'IPv4 (A)'], ['AAAA', 'IPv6 (AAAA)'], ['CNAME', 'Alias (CNAME)'], ['MX', 'Mail (MX)'], ['NS', 'Name servers (NS)'], ['TXT', 'Text (TXT)'], ['CAA', 'Certificate issuers (CAA)']];
    const answers = await Promise.all(kinds.map(async ([kind, label]) => {
        try {
            const records = await dns.resolve(host, kind);
            return records.map((r) => {
                if (kind === 'MX') return { label, value: `${r.exchange} (priority ${r.priority})` };
                if (kind === 'TXT') return { label, value: r.join('') };
                if (kind === 'CAA') return { label, value: Object.entries(r).filter(([k]) => k !== 'critical').map(([k, v]) => `${k}: ${v}`).join(', ') };
                return { label, value: r };
            });
        } catch (err) {
            return ['ENODATA', 'ENOTFOUND'].includes(err.code) ? [] : [{ label, value: 'The DNS server didn’t answer', state: 'bad' }];
        }
    }));
    const rows = answers.flat();
    return { verdict: 'info', message: rows.length ? `${plural(rows.length, 'record')} for ${host}.` : `${host} has no DNS records.`, rows };
});

const whois = tool('whois_lookup', async (req) => {
    const host = readHostname(req.body.domain).replace(/^www\./, '');
    const { registered, record } = await askRegistry(host);
    if (registered === null) throw new ToolError(`The registry for .${host.split('.').pop()} doesn’t answer this kind of question.`, 502);
    if (!registered) return { verdict: 'info', message: `The registry has no record of ${host}. Use the main domain, without a subdomain.`, rows: [] };
    const info = readRecord(record);
    return {
        verdict: 'info',
        message: `${host} is registered.`,
        rows: [
            { label: 'Registrar', value: info.registrar || 'Not given' },
            { label: 'Registered', value: day(info.created) },
            { label: 'Last changed', value: day(info.updated) },
            { label: 'Runs out', value: day(info.expires) },
            { label: 'Name servers', value: info.nameservers.join(', ') || 'Not given' },
            { label: 'DNSSEC', value: info.signed === null ? 'Not given' : info.signed ? 'On' : 'Off' }
        ]
    };
});

const PORTS = [[21, 'FTP'], [22, 'SSH'], [23, 'Telnet'], [25, 'SMTP'], [53, 'DNS'], [80, 'HTTP'], [110, 'POP3'], [143, 'IMAP'], [443, 'HTTPS'], [3306, 'MySQL'], [3389, 'Remote desktop'], [5432, 'PostgreSQL'], [6379, 'Redis'], [8080, 'HTTP (other)'], [27017, 'MongoDB']];
const RISKY = new Set([21, 23, 3306, 3389, 5432, 6379, 27017]);

const ports = tool('port_scan', async (req) => {
    if (req.body.allowed !== true) throw new InputError('Confirm that you own this server or have permission to test it.');
    const host = readHostname(req.body.domain);
    const found = await Promise.all(PORTS.map(async ([port, name]) => ({ port, name, state: await isPortOpen(host, port) })));
    const open = found.filter((p) => p.state === 'open');
    const risky = open.filter((p) => RISKY.has(p.port));
    return {
        verdict: risky.length ? 'bad' : 'info',
        message: `${open.length} of ${PORTS.length} ports are open.`,
        rows: found.map((p) => ({ label: `${p.port} ${p.name}`, value: p.state[0].toUpperCase() + p.state.slice(1), state: p.state !== 'open' ? undefined : RISKY.has(p.port) ? 'bad' : 'good' })),
        note: risky.length ? `${risky.map((p) => p.name).join(', ')} shouldn’t be reachable from the whole internet. Put it behind a firewall or a VPN.` : undefined
    };
});

const HEADERS = [
    ['strict-transport-security', 'Strict-Transport-Security'],
    ['content-security-policy', 'Content-Security-Policy'],
    ['x-frame-options', 'X-Frame-Options'],
    ['x-content-type-options', 'X-Content-Type-Options'],
    ['referrer-policy', 'Referrer-Policy'],
    ['permissions-policy', 'Permissions-Policy']
];

const headers = tool('headers_analyzer', async (req) => {
    const response = await publicFetch(req.body.url, { maxBytes: 1 });
    const value = (name) => [response.headers[name]].flat().filter(Boolean).join('; ');
    const rows = HEADERS.map(([name, label]) => {
        if (value(name)) return { label, value: value(name).slice(0, 300), state: 'good' };
        if (name === 'x-frame-options' && /frame-ancestors/i.test(value('content-security-policy'))) return { label, value: 'Covered by frame-ancestors in the content security policy', state: 'good' };
        return { label, value: 'Missing', state: 'bad' };
    });
    const present = rows.filter((r) => r.state === 'good').length;
    for (const name of ['server', 'x-powered-by']) if (value(name)) rows.push({ label: `Shows its software (${name})`, value: value(name) });
    return { verdict: present === HEADERS.length ? 'good' : 'bad', message: `${present} of ${HEADERS.length} protective headers are set on ${response.url}.`, rows };
});

const subdomains = tool('subdomains_find', async (req) => {
    const host = readHostname(req.body.domain).replace(/^www\./, '');
    let entries;
    try {
        const response = await publicFetch(`https://crt.sh/?q=${encodeURIComponent(`%.${host}`)}&output=json`, { timeout: 20000, maxBytes: 8000000 });
        entries = JSON.parse(response.body);
    } catch {
        throw new ToolError('The certificate log (crt.sh) didn’t answer. It’s often busy, so try again in a few minutes.', 502);
    }
    const names = [...new Set(entries.flatMap((e) => e.name_value.toLowerCase().split('\n')))].filter((n) => n.endsWith(`.${host}`) && !n.startsWith('*')).sort();
    return {
        verdict: 'info',
        message: names.length ? `${plural(names.length, 'name')} under ${host} in public certificate logs${names.length > 150 ? '. Here are the first 150' : ''}.` : `No names under ${host} in public certificate logs.`,
        rows: names.slice(0, 150).map((n) => ({ label: n, value: '' }))
    };
});

// Spamhaus and the others answer through DNS: 127.0.0.x means listed, "not
// found" means not listed, and 127.255.255.x means they refused the question.
const LISTS = [['zen.spamhaus.org', 'Spamhaus'], ['bl.spamcop.net', 'SpamCop'], ['b.barracudacentral.org', 'Barracuda']];

function readListAnswer(addresses) {
    if (addresses.some((a) => a.startsWith('127.255.255.'))) return 'unknown';
    return addresses.some((a) => a.startsWith('127.')) ? 'listed' : 'unknown';
}

const blocklists = tool('blacklist_check', async (req) => {
    const target = text(req.body.target, 'IP address or domain', { max: 253, required: true });
    let ip = target;
    if (net.isIP(target)) readPublicIp(target);
    else [ip] = await dns.resolve4(readHostname(target));
    if (!net.isIPv4(ip) || !isPublicAddress(ip)) throw new ToolError('Only public IPv4 addresses can be checked.');
    const reversed = ip.split('.').reverse().join('.');
    const rows = await Promise.all(LISTS.map(async ([zone, label]) => {
        let state;
        try {
            state = readListAnswer(await dns.resolve4(`${reversed}.${zone}`));
        } catch (err) {
            state = err.code === 'ENOTFOUND' ? 'clear' : 'unknown';
        }
        return { label, value: { listed: 'Listed', clear: 'Not listed', unknown: 'Didn’t answer us' }[state], state: { listed: 'bad', clear: 'good' }[state] };
    }));
    const listed = rows.filter((r) => r.state === 'bad').length;
    const answered = rows.filter((r) => r.state).length;
    return {
        verdict: listed ? 'bad' : answered ? 'good' : 'info',
        message: listed ? `${ip} is on ${plural(listed, 'blocklist')}.` : answered ? `${ip} isn’t on the ${plural(answered, 'blocklist')} that answered.` : 'None of the blocklists answered us.',
        rows
    };
});

const technologies = tool('tech_detect', async (req) => {
    const response = await publicFetch(req.body.url);
    const { body: html, headers: h } = response;
    const signs = [
        ['WordPress', /wp-content\/|wp-includes\//], ['Shopify', /cdn\.shopify\.com|Shopify\.theme/], ['Next.js', /\/_next\/static|__NEXT_DATA__/],
        ['Nuxt', /__NUXT__|\/_nuxt\//], ['Wix', /static\.wixstatic\.com/], ['Squarespace', /static1\.squarespace\.com/], ['Webflow', /data-wf-(page|site)/],
        ['Drupal', /Drupal\.settings|\/sites\/default\/files/], ['jQuery', /jquery[.-][\d.]*(min\.)?js/i], ['Google Analytics', /googletagmanager\.com\/gtag|google-analytics\.com/],
        ['Google Tag Manager', /googletagmanager\.com\/gtm/], ['Tailwind CSS', /cdn\.tailwindcss\.com|--tw-/], ['Bootstrap', /bootstrap[.\d-]*(min\.)?(css|js)/i]
    ].filter(([, pattern]) => pattern.test(html)).map(([name]) => ({ label: name, value: 'Found in the page' }));
    if (h['cf-ray']) signs.push({ label: 'Cloudflare', value: 'Found in the headers' });
    if (h['x-vercel-id']) signs.push({ label: 'Vercel', value: 'Found in the headers' });
    if (h['x-nf-request-id']) signs.push({ label: 'Netlify', value: 'Found in the headers' });
    if (h['x-powered-by']) signs.push({ label: String(h['x-powered-by']), value: 'Announced by x-powered-by' });
    if (h.server) signs.push({ label: String(h.server), value: 'Announced by the server header' });
    return { verdict: 'info', message: signs.length ? `Found ${plural(signs.length, 'sign')} of what runs ${new URL(response.url).hostname}.` : 'The page gives nothing away about how it was built.', rows: signs };
});

const sitemap = tool('sitemap_val', async (req) => {
    const url = readUrl(req.body.url);
    if (url.pathname === '/') url.pathname = '/sitemap.xml';
    const response = await publicFetch(url, { maxBytes: 5000000 });
    if (response.status !== 200) throw new ToolError(`There’s no sitemap at ${url.href}. The site answered with ${response.status}.`, 404);
    const isIndex = /<sitemapindex[\s>]/.test(response.body);
    const valid = isIndex || /<urlset[\s>]/.test(response.body);
    const links = [...response.body.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]);
    const strays = links.filter((l) => { try { return new URL(l).hostname !== new URL(response.url).hostname; } catch { return true; } });
    if (!valid) return { verdict: 'bad', message: 'That file isn’t a sitemap.', rows: [] };
    return {
        verdict: links.length && !strays.length ? 'good' : 'bad',
        message: `${isIndex ? 'A list of' : 'A sitemap with'} ${plural(links.length, isIndex ? 'sitemap' : 'page')}.`,
        rows: [
            { label: 'Address', value: response.url },
            { label: 'Links to other sites, or broken links', value: String(strays.length), state: strays.length ? 'bad' : 'good' }
        ]
    };
});

// Follows RFC 9309: the group that names the crawler wins over "*", the
// longest matching rule wins, and "allow" wins a tie.
function robotsAllows(file, agent, path) {
    const groups = [];
    let group = null;
    let lastWasAgent = false;
    for (const raw of file.split(/\r\n?|\n/)) {
        const match = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
        if (!match) continue;
        const field = match[1].toLowerCase();
        const value = match[2];
        if (field === 'user-agent') {
            if (!lastWasAgent) groups.push((group = { agents: [], rules: [] }));
            group.agents.push(value.toLowerCase());
            lastWasAgent = true;
        } else {
            if (group && (field === 'allow' || field === 'disallow') && value) group.rules.push({ allow: field === 'allow', value });
            if (field === 'allow' || field === 'disallow') lastWasAgent = false;
        }
    }
    const name = agent.toLowerCase();
    let mine = groups.filter((g) => g.agents.some((a) => a !== '*' && a && name.includes(a)));
    if (!mine.length) mine = groups.filter((g) => g.agents.includes('*'));
    // Matches without building a pattern from the file, which could be slow on purpose.
    const matches = (rule) => {
        const anchored = rule.endsWith('$');
        const parts = (anchored ? rule.slice(0, -1) : rule).split('*');
        if (!path.startsWith(parts[0])) return false;
        let at = parts[0].length;
        for (let i = 1; i < parts.length; i += 1) {
            if (anchored && i === parts.length - 1) return path.length - parts[i].length >= at && path.endsWith(parts[i]);
            const found = path.indexOf(parts[i], at);
            if (found === -1) return false;
            at = found + parts[i].length;
        }
        return !anchored || at === path.length;
    };
    const best = mine.flatMap((g) => g.rules).filter((r) => matches(r.value)).sort((a, b) => b.value.length - a.value.length || b.allow - a.allow)[0];
    return { allowed: best ? best.allow : true, rule: best ? `${best.allow ? 'Allow' : 'Disallow'}: ${best.value}` : null };
}

const robots = tool('robots_test', async (req) => {
    const url = readUrl(req.body.url);
    const agent = text(req.body.userAgent, 'Crawler name', { max: 100 }) || '*';
    const path = text(req.body.checkPath, 'Path', { max: 500 }) || '/';
    if (!path.startsWith('/')) throw new InputError('The path must start with a slash, like /admin.');
    const response = await publicFetch(new URL('/robots.txt', url));
    if (response.status >= 500) throw new ToolError(`The site answered with an error (${response.status}).`, 502);
    if (response.status !== 200) return { verdict: 'info', message: 'The site has no robots.txt, so crawlers may visit every page.', rows: [] };
    const { allowed, rule } = robotsAllows(response.body, agent, path);
    return {
        verdict: 'info',
        message: `${agent === '*' ? 'Crawlers' : agent} ${allowed ? 'may' : 'may not'} visit ${path}.`,
        rows: [{ label: 'Rule that decides', value: rule || 'No rule matches, so it’s allowed' }, { label: 'File', value: response.url }]
    };
});

const list = (req, res) => res.json({
    success: true,
    switchedOff: [
        ...(hasKey('breach') ? [] : ['email-breach']),
        ...(hasKey('virustotal') ? [] : ['link-scan', 'file-scan']),
        ...(hasKey('abuseipdb') ? [] : ['ip-reputation'])
    ]
});

module.exports = { blocklists, certificate, dnsRecords, emailBreach, fileScan, headers, ipReputation, list, ports, readListAnswer, robots, robotsAllows, site, sitemap, subdomains, technologies, urlScan, whois };
