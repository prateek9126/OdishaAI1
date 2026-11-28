const { getDatabase, initDatabase } = require('../src/config/database');
const { seedDatabase } = require('./seed');
const logger = require('../src/utils/logger');

function runInit() {
  try {
    logger.info('[InitDB] Starting database initialization and migration...');
    const db = getDatabase();

    // 1. Initialize schema and apply performance indices
    initDatabase(db);
    logger.info('[InitDB] Schema created and pragmas verified.');

    // 2. Check existing record count
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    logger.info(`[InitDB] Existing users in database: ${userCount}`);

    const shouldSeed = process.argv.includes('--seed') || userCount === 0;

    if (shouldSeed) {
      logger.info('[InitDB] Seeding demonstration records (Eleanor Vance & Sarah Jenkins)...');
      seedDatabase(db);
      logger.info('[InitDB] Demonstration data seeded successfully.');
    }

    // 3. Output table inventory summary
    const tables = db.prepare(`
      SELECT name FROM sqlite_master 
      WHERE type='table' AND name NOT LIKE 'sqlite_%'
      ORDER BY name
    `).all();

    logger.info(`[InitDB] Total active tables (${tables.length}): ${tables.map(t => t.name).join(', ')}`);
    logger.info('[InitDB] Database ready for production operation.');
    process.exit(0);
  } catch (err) {
    logger.error(`[InitDB] Database initialization failed: ${err.message}`);
    process.exit(1);
  }
}

runInit();
