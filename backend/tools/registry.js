const { publicFetch } = require('../lib/publicFetch');

// Which domain registry answers for each ending. IANA publishes the list.
let servers = null;
let loadedAt = 0;

async function registryFor(ending) {
    if (!servers || Date.now() - loadedAt > 24 * 60 * 60 * 1000) {
        const response = await publicFetch('https://data.iana.org/rdap/dns.json', { maxBytes: 2000000 });
        const list = new Map();
        for (const [endings, urls] of JSON.parse(response.body).services) {
            const url = urls.find((u) => u.startsWith('https:'));
            if (url) endings.forEach((e) => list.set(e.toLowerCase(), url));
        }
        servers = list;
        loadedAt = Date.now();
    }
    return servers.get(ending);
}

// Returns { registered: true | false | null, record }. null means the registry
// can't be asked, so nobody should be told that the name is free.
async function askRegistry(domain) {
    const base = await registryFor(domain.split('.').pop());
    if (!base) return { registered: null };
    const response = await publicFetch(`${base.replace(/\/?$/, '/')}domain/${domain}`, { headers: { Accept: 'application/rdap+json' } });
    if (response.status === 404) return { registered: false };
    if (response.status !== 200) return { registered: null };
    try {
        return { registered: true, record: JSON.parse(response.body) };
    } catch {
        return { registered: true };
    }
}

function readRecord(record) {
    const event = (name) => record?.events?.find((e) => e.eventAction === name)?.eventDate || null;
    const registrar = record?.entities?.find((e) => e.roles?.includes('registrar'));
    return {
        registrar: registrar?.vcardArray?.[1]?.find((p) => p[0] === 'fn')?.[3] || null,
        created: event('registration'),
        updated: event('last changed'),
        expires: event('expiration'),
        nameservers: (record?.nameservers || []).map((n) => n.ldhName?.toLowerCase()).filter(Boolean),
        signed: record?.secureDNS?.delegationSigned ?? null
    };
}

module.exports = { askRegistry, readRecord };
