const db = require('../config/database');
const { tellOffice } = require('../services/emailService');
const { email, oneOf, route, someOf, text, webLink, InputError } = require('../lib/input');
const { requireHuman } = require('../lib/humanCheck');

const LEAD_STATUSES = ['new', 'contacted', 'converted', 'lost'];
const ORDER_STATUSES = ['pending', 'processing', 'filed', 'completed', 'cancelled'];
const PAYMENT_STATUSES = ['unpaid', 'paid', 'refunded'];
const SOURCES = ['home', 'security', 'ai-security', 'web-development', 'business-formation', 'tax', 'ecommerce', 'domains', 'newsletter'];

// Prices live here, never in the request.
const PACKAGES = {
    llc: { name: 'US LLC', price: 199 },
    ltd: { name: 'UK Ltd', price: 99 },
    itin: { name: 'US ITIN', price: 199 }
};
const EXTRAS = ['Payoneer', 'Wise Business', 'Sunrate', 'Airwallex', 'Revolut Business', 'Stripe', 'PayPal', 'Square'];

const createLead = route(async (req, res) => {
    const { body } = req;
    const lead = {
        name: text(body.name, 'Name', { max: 100, required: true }),
        email: email(body.email),
        phone: text(body.phone, 'Phone', { max: 40 }),
        company: text(body.company, 'Company', { max: 150 }),
        subject: text(body.subject, 'Subject', { max: 150 }) || 'General enquiry',
        message: text(body.message, 'Message', { max: 5000, required: true }),
        site: webLink(body.site, 'Website'),
        source: oneOf(body.source, 'Source', SOURCES)
    };
    await requireHuman(req);

    const message = lead.site ? `${lead.message}\n\nWebsite: ${lead.site}` : lead.message;
    const { id } = await db.run(
        'INSERT INTO crm_leads (name, email, phone, company, source, subject, message) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [lead.name, lead.email, lead.phone, lead.company, lead.source, lead.subject, message]
    );
    tellOffice({
        subject: `New enquiry from ${lead.name}: ${lead.subject}`,
        replyTo: lead.email,
        rows: [['Name', lead.name], ['Email', lead.email], ['Phone', lead.phone], ['Company', lead.company], ['Subject', lead.subject], ['Message', message], ['Sent from', lead.source]]
    }, 'lead', id);
    res.status(201).json({ success: true, reference: `SO-${id}` });
});

const requestFormation = route(async (req, res) => {
    const { body } = req;
    const type = oneOf(body.type, 'Package', Object.keys(PACKAGES));
    const { name: packageName, price } = PACKAGES[type];
    const extras = someOf(body.extras, 'Accounts', EXTRAS);
    const person = {
        name: text(body.name, 'Name', { max: 100, required: true }),
        email: email(body.email),
        phone: text(body.phone, 'Phone', { max: 40 }),
        company: text(body.companyName, 'Company name', { max: 150, required: type !== 'itin' })
    };
    await requireHuman(req);

    const message = `Package: ${packageName}\nAccounts to help with: ${extras.join(', ') || 'none'}`;
    const lead = await db.run(
        'INSERT INTO crm_leads (name, email, phone, company, source, subject, message) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [person.name, person.email, person.phone, person.company, 'business-formation', `${packageName} request`, message]
    );
    const order = await db.run(
        'INSERT INTO crm_orders (client_id, order_type, amount, details_json) VALUES (?, ?, ?, ?)',
        [lead.id, type, price, JSON.stringify({ companyName: person.company, extras })]
    );
    tellOffice({
        subject: `New ${packageName} request from ${person.name}`,
        replyTo: person.email,
        rows: [['Name', person.name], ['Email', person.email], ['Phone', person.phone], ['Company name', person.company], ['Package', `${packageName}, $${price}`], ['Accounts', extras.join(', ')]]
    }, 'order', order.id);
    res.status(201).json({ success: true, reference: `SO-F${order.id}`, amount: price });
});

const getLeads = route(async (req, res) => {
    res.json({ success: true, leads: await db.all('SELECT * FROM crm_leads ORDER BY id DESC LIMIT 500') });
});

const updateLead = route(async (req, res) => {
    const status = oneOf(req.body.status, 'Status', LEAD_STATUSES);
    const notes = text(req.body.notes, 'Notes', { max: 5000 });
    const { changes } = await db.run('UPDATE crm_leads SET status = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, notes, Number(req.params.id)]);
    if (!changes) return res.status(404).json({ success: false, error: 'That enquiry no longer exists.' });
    res.json({ success: true });
});

const getOrders = route(async (req, res) => {
    const orders = await db.all(
        'SELECT o.*, l.name AS client_name, l.email AS client_email, l.company AS company FROM crm_orders o LEFT JOIN crm_leads l ON o.client_id = l.id ORDER BY o.id DESC LIMIT 500'
    );
    res.json({ success: true, orders });
});

const updateOrder = route(async (req, res) => {
    const { status, paymentStatus } = req.body;
    if (status === undefined && paymentStatus === undefined) throw new InputError('Nothing to change.');
    if (status !== undefined) oneOf(status, 'Status', ORDER_STATUSES);
    if (paymentStatus !== undefined) oneOf(paymentStatus, 'Payment', PAYMENT_STATUSES);
    const { changes } = await db.run(
        'UPDATE crm_orders SET status = COALESCE(?, status), payment_status = COALESCE(?, payment_status), updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [status ?? null, paymentStatus ?? null, Number(req.params.id)]
    );
    if (!changes) return res.status(404).json({ success: false, error: 'That order no longer exists.' });
    res.json({ success: true });
});

module.exports = { createLead, getLeads, getOrders, requestFormation, updateLead, updateOrder };
