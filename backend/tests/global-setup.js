/** Before the run: wipe and reseed the TEST database with this backend's own db-setup script (--reset). */
const path = require('path');
const { spawnSync } = require('child_process');

module.exports = async () => {
  require('./env');
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.resolve(__dirname, '../scripts/db-setup.js'), '--reset'], { env: { ...process.env }, encoding: 'utf8', timeout: 300000 });
  if (r.status !== 0) throw new Error('db-setup --reset failed:\n' + r.stdout + r.stderr);
  console.log(`\n[setup] ${process.env.DB_NAME} reset + seeded in ${((Date.now() - t) / 1000).toFixed(1)} s`);
};
