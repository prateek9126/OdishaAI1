const app = require('./app');
const config = require('./config');
const { getDatabase } = require('./config/database');
const { seedDatabase } = require('../database/seed');

// Initialize database and seed if empty
const db = getDatabase();
seedDatabase(db);
try {
  const { seedFamilyTree } = require('../database/family_tree_seed');
  seedFamilyTree(db);
} catch (e) {
  console.warn('Family tree seed notice:', e.message);
}
try {
  const { seedRecoveryProgress } = require('./seeds/seedRecoveryProgress');
  seedRecoveryProgress(db);
} catch (e) {
  console.warn('Recovery progress seed notice:', e.message);
}

const server = app.listen(config.port, () => {
  console.log(`====================================================`);
  console.log(`  MASTHISHQ COGNITIVE ASSISTANCE PLATFORM (PHASE 9)`);
  console.log(`  Production Release & Launch Build`);
  console.log(`  Backend API listening on port ${config.port}`);
  console.log(`  Environment: ${config.nodeEnv}`);
  console.log(`  Database: ${config.databasePath}`);
  console.log(`  API Health: http://localhost:${config.port}/api/health`);
  console.log(`====================================================`);
});

// Graceful Shutdown
function handleShutdown(signal) {
  console.log(`\nReceived ${signal}. Gracefully shutting down Masthishq backend...`);
  server.close(() => {
    try {
      db.close();
      console.log('Database connection closed.');
    } catch (e) {
      console.error('Error closing database:', e.message);
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

module.exports = server;
