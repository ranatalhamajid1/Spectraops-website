const db = require('../config/database');
const { tellOffice } = require('../services/emailService');
const { email, oneOf, route, text, webLink } = require('../lib/input');
const { requireHuman } = require('../lib/humanCheck');

const STATUSES = ['applied', 'reviewing', 'interviewing', 'offered', 'rejected'];

const getOpenJobs = route(async (req, res) => {
    const jobs = await db.all('SELECT id, title, department, location, employment_type, description, requirements FROM job_listings WHERE is_active = 1 ORDER BY id DESC');
    res.json({ success: true, jobs });
});

const apply = route(async (req, res) => {
    const job = await db.get('SELECT id, title FROM job_listings WHERE id = ? AND is_active = 1', [Number(req.body.jobId)]);
    if (!job) return res.status(404).json({ success: false, error: 'This job has closed.' });
    const person = {
        name: text(req.body.name, 'Name', { max: 100, required: true }),
        email: email(req.body.email),
        resume: webLink(req.body.resumeUrl, 'CV link', { required: true }),
        letter: text(req.body.coverLetter, 'Message', { max: 5000 })
    };
    await requireHuman(req);
    const { id } = await db.run(
        'INSERT INTO job_applications (job_id, name, email, cover_letter, resume_path) VALUES (?, ?, ?, ?, ?)',
        [job.id, person.name, person.email, person.letter, person.resume]
    );
    tellOffice({
        subject: `${person.name} applied for ${job.title}`,
        replyTo: person.email,
        rows: [['Name', person.name], ['Email', person.email], ['CV', person.resume], ['Message', person.letter]]
    }, 'application', id);
    res.status(201).json({ success: true, reference: `SO-J${id}` });
});

const getAllJobs = route(async (req, res) => {
    res.json({ success: true, jobs: await db.all('SELECT * FROM job_listings ORDER BY id DESC') });
});

const readJob = (body) => [
    text(body.title, 'Title', { max: 150, required: true }),
    text(body.department, 'Department', { max: 100, required: true }),
    text(body.location, 'Location', { max: 100 }) || 'Remote',
    text(body.employmentType, 'Type', { max: 50 }) || 'Full-time',
    text(body.description, 'Description', { max: 5000, required: true }),
    text(body.requirements, 'Requirements', { max: 5000 })
];

const createJob = route(async (req, res) => {
    const { id } = await db.run('INSERT INTO job_listings (title, department, location, employment_type, description, requirements) VALUES (?, ?, ?, ?, ?, ?)', readJob(req.body));
    res.status(201).json({ success: true, id });
});

const setJobOpen = route(async (req, res) => {
    const { changes } = await db.run('UPDATE job_listings SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [req.body.open === true ? 1 : 0, Number(req.params.id)]);
    if (!changes) return res.status(404).json({ success: false, error: 'That job no longer exists.' });
    res.json({ success: true });
});

const getApplications = route(async (req, res) => {
    res.json({ success: true, applications: await db.all('SELECT a.*, j.title AS job_title FROM job_applications a JOIN job_listings j ON a.job_id = j.id ORDER BY a.id DESC LIMIT 500') });
});

const updateApplication = route(async (req, res) => {
    const { changes } = await db.run('UPDATE job_applications SET status = ? WHERE id = ?', [oneOf(req.body.status, 'Status', STATUSES), Number(req.params.id)]);
    if (!changes) return res.status(404).json({ success: false, error: 'That application no longer exists.' });
    res.json({ success: true });
});

module.exports = { apply, createJob, getAllJobs, getApplications, getOpenJobs, setJobOpen, updateApplication };
