/** Dispatch: bookings waiting for a driver, available drivers, assigning (by hand or automatically). */
const db = require('../lib/db');
const trips = require('../lib/trips');
const { loadPeople, loadBookings, enrichWith, sortList, publicDriver, awaitingWhere } = require('./common.service');

async function dispatch(P = null) {
  let w;
  [P, w] = await Promise.all([P || loadPeople(), loadBookings(awaitingWhere, [new Date(Date.now() - 2 * 3600e3)])]);
  const waiting = sortList(w.map(enrichWith(P)));
  const drivers = P.drivers.filter(d => d.status === 'available').map(d => ({ ...publicDriver(d), car: P.car.get(d.carId) || undefined }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
  return { waiting, drivers };
}

const assign = (ref, driverId) => db.tx(c => trips.assign(c, ref, driverId));

async function autoAssign() {
  const { waiting, drivers: free } = await dispatch();
  const done = [];
  const pool = [...free];
  // a driver who declined a job in the app is not given it again
  const declined = new Set((await db.q('SELECT ref, driver_id FROM booking_declines')).map(x => x.ref + '|' + x.driver_id));
  for (const b of waiting.sort((a, c) => a.pickupAt.localeCompare(c.pickupAt))) {
    // nearest available driver whose car matches the class, otherwise the nearest one
    const ok = d => !declined.has(b.ref + '|' + d.id);
    let i = pool.findIndex(d => ok(d) && d.car && d.car.use === b.classId);
    if (i < 0) i = pool.findIndex(ok);
    if (i < 0) { if (!pool.length) break; continue; }
    await assign(b.ref, pool[i].id);
    done.push({ ref: b.ref, driver: pool[i].name });
    pool.splice(i, 1);
  }
  return done;
}

module.exports = { dispatch, assign, autoAssign };
