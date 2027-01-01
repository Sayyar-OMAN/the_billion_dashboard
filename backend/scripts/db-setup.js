/**
 * Creates the database (DB_NAME) and its tables, then adds demo data when it is empty.
 *
 *   npm run db:setup            create database + tables (if missing) and seed an empty database
 *   npm run db:setup -- --reset  ERASE all rows in DB_NAME and seed again: a *_test_staging database only,
 *                                any other *_staging database also needs --yes-wipe-shared-data
 *
 * Safety: refuses any DB_NAME that does not end with "_staging", and never touches any other database.
 */
const path = require('path');
const fs = require('fs');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* use the environment */ }
const mysql = require('mysql2/promise');
const db = require('../lib/db');
const { seed } = require('./seed');

const NAME = process.env.DB_NAME || '';
const RESET = process.argv.includes('--reset');
// --reset wipes every row: allowed on its own only for a test database (*_test_staging). The shared staging database
// (the one the server and the apps use) needs --yes-wipe-shared-data too, so it is never wiped by a habit or a typo.
if (RESET && !/_test_staging$/.test(NAME) && !process.argv.includes('--yes-wipe-shared-data')) {
  console.error(`[db] --reset would ERASE every booking, customer and driver in "${NAME}" (not a *_test_staging database).\n` +
    '[db] Nothing was changed. If this is really wanted: node scripts/db-setup.js --reset --yes-wipe-shared-data');
  process.exit(1);
}

(async () => {
  if (!/^[a-z0-9_]+_staging$/.test(NAME)) {
    console.error(`[db] DB_NAME must end with "_staging" (got "${NAME}"). Nothing was changed.`);
    process.exit(1);
  }
  const admin = await mysql.createConnection(db.config({ multipleStatements: true }));
  const [found] = await admin.query('SHOW DATABASES LIKE ?', [NAME]);
  if (!found.length) {
    await admin.query(`CREATE DATABASE \`${NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`[db] Created database ${NAME}`);
  } else {
    console.log(`[db] Database ${NAME} already exists — creating missing tables only`);
  }
  await admin.changeUser({ database: NAME });
  await admin.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  // columns added after the first release (CREATE TABLE IF NOT EXISTS does not add them to existing tables)
  const [cols] = await admin.query("SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users'", [NAME]);
  if (!cols.some(x => x.c === 'session_v')) {
    await admin.query('ALTER TABLE users ADD COLUMN session_v INT NOT NULL DEFAULT 0 AFTER role');
    console.log('[db] Added users.session_v');
  }
  for (const t of ['transfer_classes', 'rental_cars']) { // photo uploaded on the dashboard's pricing page
    const [c] = await admin.query("SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'photo'", [NAME, t]);
    if (!c.length) {
      await admin.query(`ALTER TABLE \`${t}\` ADD COLUMN photo VARCHAR(300) NOT NULL DEFAULT '' AFTER img`);
      console.log(`[db] Added ${t}.photo`);
    }
  }
  console.log('[db] Tables ready');

  if (RESET) {
    const tables = ['notices', 'devices', 'booking_declines', 'payments', 'driver_documents', 'accounts', 'bookings', 'drivers', 'cars', 'customers',
      'payouts', 'messages', 'activity', 'routes', 'promos', 'transfer_classes', 'rental_cars', 'airport_services', 'users', 'meta'];
    await admin.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of tables) await admin.query(`DELETE FROM \`${t}\``);
    await admin.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log(`[db] --reset: all rows in ${NAME} removed`);
  }
  const [[{ n }]] = await admin.query('SELECT COUNT(*) n FROM users');
  await admin.end();

  if (n === 0) {
    await seed();
    console.log('[db] Demo data added');
  } else {
    console.log('[db] Data already present — not seeded (use --reset to start again)');
  }
  await db.close();
})().catch(async e => { console.error('[db] Failed:', e.message); await db.close(); process.exit(1); });
