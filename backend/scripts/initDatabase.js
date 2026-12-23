require('dotenv').config();
const db = require('../config/database');

async function initDatabase() {
    try {
        console.log('🔧 Initializing SpectraOps database...');
        await db.initialize();
        
        // Display some stats
        const stats = await db.getContactStats();
        console.log('📊 Database Statistics:');
        console.log(`   - Total contacts: ${stats.total}`);
        console.log(`   - Services available: ${stats.byService.length}`);
        console.log('');
        console.log('✅ Database initialized successfully!');
        console.log('');
        console.log('🔑 Admin username: admin (password comes from ADMIN_PASSWORD)');
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Database initialization failed:', error);
        process.exit(1);
    }
}

initDatabase();