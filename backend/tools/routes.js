const express = require('express');
const tools = require('./controller');
const { limit } = require('../lib/limits');

const router = express.Router();

router.get('/', tools.list);

// Each of these makes this server contact someone else's.
router.use(limit({ minutes: 15, max: 40, message: 'You’ve run a lot of checks. Wait 15 minutes, then carry on.' }));
router.post('/site-check', tools.site);
router.post('/email-breach', tools.emailBreach);
router.post('/link-scan', tools.urlScan);
router.post('/file-scan', tools.fileScan);
router.post('/ip-reputation', tools.ipReputation);
router.post('/certificate', tools.certificate);
router.post('/dns', tools.dnsRecords);
router.post('/whois', tools.whois);
router.post('/ports', limit({ minutes: 60, max: 5, message: 'You can scan 5 servers an hour. Try again later.' }), tools.ports);
router.post('/headers', tools.headers);
router.post('/subdomains', tools.subdomains);
router.post('/blocklists', tools.blocklists);
router.post('/technologies', tools.technologies);
router.post('/sitemap', tools.sitemap);
router.post('/robots', tools.robots);

module.exports = router;
