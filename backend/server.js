require('dotenv').config({ quiet: true });
const db = require('./config/database');
const app = require('./app');

const PORT = process.env.PORT || 3000;

db.initialize()
    .then(() => app.listen(PORT, () => console.log(`SpectraOps is running on port ${PORT}`)))
    .catch((err) => {
        console.error('The database could not be opened:', err);
        process.exit(1);
    });
