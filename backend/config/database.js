const sqlite3 = require('sqlite3');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');

class Database {
    constructor() {
        this.dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../data/spectraops.db');
        this.db = null;
    }

    async initialize() {
        const dataDir = path.dirname(this.dbPath);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        this.db = new sqlite3.Database(this.dbPath);
        await this.createTables();
        await this.seedDefaultData();
    }

    async createTables() {
        const tables = [
            // Admin users table
            `CREATE TABLE IF NOT EXISTS admin_users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT DEFAULT 'admin',
                is_active BOOLEAN DEFAULT 1,
                last_login DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,

            // Security tool usage table
            `CREATE TABLE IF NOT EXISTS security_tool_usage (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tool_name TEXT NOT NULL,
                input_data_hash TEXT NOT NULL,
                result_summary TEXT,
                ip_address TEXT,
                user_agent TEXT,
                processing_time_ms INTEGER,
                success BOOLEAN NOT NULL,
                error_message TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,

            // Email notifications log
            `CREATE TABLE IF NOT EXISTS email_notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                recipient_email TEXT NOT NULL,
                subject TEXT NOT NULL,
                body TEXT,
                email_type TEXT NOT NULL,
                related_id INTEGER,
                status TEXT DEFAULT 'pending',
                sent_at DATETIME,
                delivery_status TEXT,
                error_message TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,

            // User MFA settings table
            `CREATE TABLE IF NOT EXISTS user_mfa (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                mfa_secret TEXT NOT NULL,
                mfa_enabled BOOLEAN DEFAULT 0,
                backup_codes TEXT,
                last_step INTEGER,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES admin_users (id) ON DELETE CASCADE
            )`,

            // Refresh tokens table
            `CREATE TABLE IF NOT EXISTS refresh_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token TEXT NOT NULL UNIQUE,
                expires_at DATETIME NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                revoked BOOLEAN DEFAULT 0,
                FOREIGN KEY (user_id) REFERENCES admin_users (id) ON DELETE CASCADE
            )`,

            // CRM Leads table
            `CREATE TABLE IF NOT EXISTS crm_leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT,
                company TEXT,
                source TEXT,
                subject TEXT,
                message TEXT,
                status TEXT DEFAULT 'new',
                notes TEXT,
                assigned_to INTEGER,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (assigned_to) REFERENCES admin_users (id) ON DELETE SET NULL
            )`,

            // CRM Orders table
            `CREATE TABLE IF NOT EXISTS crm_orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                client_id INTEGER,
                order_type TEXT NOT NULL,
                status TEXT DEFAULT 'pending',
                amount DECIMAL(10, 2) NOT NULL,
                payment_status TEXT DEFAULT 'unpaid',
                details_json TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (client_id) REFERENCES crm_leads (id) ON DELETE SET NULL
            )`,

            // Blog Posts & Security Advisories table
            `CREATE TABLE IF NOT EXISTS blog_posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                slug TEXT UNIQUE NOT NULL,
                content TEXT NOT NULL,
                category TEXT,
                tags TEXT,
                author_id INTEGER,
                status TEXT DEFAULT 'draft',
                published_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (author_id) REFERENCES admin_users (id) ON DELETE SET NULL
            )`,

            // Job Listings table
            `CREATE TABLE IF NOT EXISTS job_listings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                department TEXT NOT NULL,
                location TEXT DEFAULT 'Remote',
                employment_type TEXT DEFAULT 'Full-time',
                description TEXT NOT NULL,
                requirements TEXT,
                is_active BOOLEAN DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,

            // Job Applications table
            `CREATE TABLE IF NOT EXISTS job_applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT,
                cover_letter TEXT,
                resume_path TEXT NOT NULL,
                status TEXT DEFAULT 'applied',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (job_id) REFERENCES job_listings (id) ON DELETE CASCADE
            )`
        ];

        for (const table of tables) {
            await this.run(table);
        }

        // Columns added after the first release, for databases that already exist.
        await this.addColumn('crm_leads', 'subject', 'TEXT');
        await this.addColumn('crm_leads', 'message', 'TEXT');
        await this.addColumn('user_mfa', 'last_step', 'INTEGER');
        await this.run('CREATE INDEX IF NOT EXISTS idx_tool_usage_created ON security_tool_usage(created_at)');
    }

    async addColumn(table, column, type) {
        const columns = await this.all(`PRAGMA table_info(${table})`);
        if (!columns.some((c) => c.name === column)) await this.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }

    // Creates the staff accounts the first time. Each one needs its own
    // password in the hosting settings or in backend/.env, and an account
    // without a password isn't created. Never commit these.
    async seedDefaultData() {
        const { count } = await this.get('SELECT COUNT(*) AS count FROM admin_users');
        if (count > 0) return;
        const accounts = [
            { username: 'admin', email: 'spectraopsofficial@gmail.com', name: 'Rana Talha Majid', role: 'super_admin', password: process.env.ADMIN_PASSWORD },
            { username: 'support', email: 'support@spectraops.pk', name: 'Support', role: 'support', password: process.env.SUPPORT_PASSWORD },
            { username: 'hr', email: 'hr@spectraops.pk', name: 'Hiring', role: 'hr', password: process.env.HR_PASSWORD },
            { username: 'finance', email: 'billing@spectraops.pk', name: 'Finance', role: 'finance', password: process.env.FINANCE_PASSWORD },
            { username: 'content', email: 'content@spectraops.pk', name: 'Content', role: 'content_manager', password: process.env.CONTENT_PASSWORD }
        ].filter((account) => account.password);
        if (!accounts.length) console.warn('ADMIN_PASSWORD is not set, so no staff accounts were created.');
        for (const { username, email, name, role, password } of accounts) {
            await this.run('INSERT INTO admin_users (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)', [username, email, await bcrypt.hash(password, 12), name, role]);
        }
    }

    // Database helper methods
    run(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, changes: this.changes });
            });
        });
    }

    get(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    }

    all(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }

    // Contact-specific methods
    async createContact(contactData) {
        const {
            name, email, phone, company, subject, message, 
            serviceType, ipAddress, userAgent, referrer, source
        } = contactData;

        const result = await this.run(`
            INSERT INTO contact_submissions (
                name, email, phone, company, subject, message, 
                service_type, ip_address, user_agent, referrer, source
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [name, email, phone, company, subject, message, serviceType, ipAddress, userAgent, referrer, source]);

        return result.id;
    }

    async getContacts(filters = {}) {
        let sql = `
            SELECT c.*, s.service_name, s.priority_level, s.estimated_response_time
            FROM contact_submissions c
            LEFT JOIN contact_services s ON c.service_type = s.service_code
            WHERE 1=1
        `;
        
        const params = [];

        if (filters.status) {
            sql += ' AND c.status = ?';
            params.push(filters.status);
        }

        if (filters.service) {
            sql += ' AND c.service_type = ?';
            params.push(filters.service);
        }

        if (filters.assignedTo) {
            sql += ' AND c.assigned_to = ?';
            params.push(filters.assignedTo);
        }

        if (filters.dateFrom) {
            sql += ' AND c.created_at >= ?';
            params.push(filters.dateFrom);
        }

        if (filters.dateTo) {
            sql += ' AND c.created_at <= ?';
            params.push(filters.dateTo);
        }

        sql += ' ORDER BY c.created_at DESC';

        if (filters.limit) {
            sql += ' LIMIT ?';
            params.push(filters.limit);
        }

        return await this.all(sql, params);
    }

    async updateContactStatus(contactId, status, assignedTo = null, responseMessage = null) {
        const updates = ['status = ?', 'updated_at = CURRENT_TIMESTAMP'];
        const params = [status];

        if (assignedTo) {
            updates.push('assigned_to = ?');
            params.push(assignedTo);
        }

        if (responseMessage) {
            updates.push('response_message = ?', 'responded_at = CURRENT_TIMESTAMP');
            params.push(responseMessage);
        }

        params.push(contactId);

        return await this.run(`
            UPDATE contact_submissions 
            SET ${updates.join(', ')} 
            WHERE id = ?
        `, params);
    }

    async getContactStats() {
        const stats = {};

        // Total contacts
        const total = await this.get('SELECT COUNT(*) as count FROM contact_submissions');
        stats.total = total.count;

        // Contacts by status
        const byStatus = await this.all(`
            SELECT status, COUNT(*) as count 
            FROM contact_submissions 
            GROUP BY status
        `);
        stats.byStatus = byStatus.reduce((acc, row) => {
            acc[row.status] = row.count;
            return acc;
        }, {});

        // Recent contacts (last 7 days)
        const recent = await this.get(`
            SELECT COUNT(*) as count 
            FROM contact_submissions 
            WHERE created_at >= datetime('now', '-7 days')
        `);
        stats.recent = recent.count;

        // Contacts by service
        const byService = await this.all(`
            SELECT c.service_type, s.service_name, COUNT(*) as count
            FROM contact_submissions c
            LEFT JOIN contact_services s ON c.service_type = s.service_code
            GROUP BY c.service_type, s.service_name
            ORDER BY count DESC
        `);
        stats.byService = byService;

        // Response time stats
        const responseTime = await this.get(`
            SELECT 
                AVG(julianday(responded_at) - julianday(created_at)) * 24 as avg_hours,
                COUNT(*) as responded_count
            FROM contact_submissions 
            WHERE responded_at IS NOT NULL
        `);
        stats.responseTime = responseTime;

        return stats;
    }
}

module.exports = new Database();