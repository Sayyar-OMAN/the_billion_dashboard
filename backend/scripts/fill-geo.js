/**
 * Adds map points to bookings still running (not completed / cancelled) whose pickup or drop-off was typed
 * without one, so dispatch and the apps can draw them. Safe to run again: only empty points are filled.
 *   node scripts/fill-geo.js            (uses .env: DB_* and PASSENGER_API_URL for the lookups)
 */
const path = require('path');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* use the environment */ }
const db = require('../lib/db');
const { locate, toGeo } = require('../services/geo.service');

(async () => {
  const list = await db.q(`SELECT ref, pickup, dropoff, pickup_geo, dropoff_geo FROM bookings
    WHERE status NOT IN ('completed', 'cancelled') AND ((pickup_geo IS NULL AND pickup <> '') OR (dropoff_geo IS NULL AND dropoff <> ''))`);
  let filled = 0;
  for (const b of list) {
    const set = {};
    if (!b.pickup_geo && b.pickup) { const g = toGeo(await locate(b.pickup)); if (g) set.pickup_geo = JSON.stringify(g); }
    if (!b.dropoff_geo && b.dropoff) { const g = toGeo(await locate(b.dropoff)); if (g) set.dropoff_geo = JSON.stringify(g); }
    const cols = Object.keys(set);
    if (cols.length) { await db.run(`UPDATE bookings SET ${cols.map(k => `${k} = ?`).join(', ')} WHERE ref = ?`, [...cols.map(k => set[k]), b.ref]); filled++; }
    console.log(`${b.ref}  ${b.pickup} → ${b.dropoff || '—'}  ${cols.length ? 'filled: ' + cols.join(', ') : 'not found'}`);
  }
  console.log(`[geo] ${filled} of ${list.length} bookings got map points`);
  await db.close();
})().catch(async e => { console.error('[geo] Failed:', e.message); await db.close(); process.exit(1); });
