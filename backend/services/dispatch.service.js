/** Dispatch: bookings waiting for a driver, available drivers, assigning (by hand or automatically). */
const db = require('../lib/db');
const trips = require('../lib/trips');
const { loadPeople, loadBookings, enrichWith, sortList, publicDriver, awaitingWhere } = require('./common.service');

async function dispatch(P = null) {
  let w;
  [P, w] = await Promise.all([P || loadPeople(), loadBookings(awaitingWhere, [new Date(Date.now() - 2 * 3600e3)])]);
  const waiting = sortList(w.map(enrichWith(P)));
  // every driver: online first, then on a trip, then offline (a later trip can go to any of them; the server refuses overlaps).
  // Distance to a pickup is worked out on the page from the driver's last GPS point (loc), which the app sends during trips.
  const rank = { available: 0, on_trip: 1, off: 2 };
  const drivers = P.drivers.map(d => ({ ...publicDriver(d), car: P.car.get(d.carId) || undefined }))
    .sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3) || b.rating - a.rating || a.name.localeCompare(b.name));
  return { waiting, drivers };
}

const assign = (ref, driverId) => db.tx(c => trips.staffAssign(c, ref, driverId));

// km between two { lat, lng } points (straight line)
function km(a, b) {
  if (!a || !b) return null;
  const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

async function autoAssign() {
  const { waiting, drivers: free } = await dispatch();
  const done = [];
  const pool = free.filter(d => d.status === 'available'); // auto-assign uses online drivers only
  // a driver who declined a job in the app is not given it again
  const declined = new Set((await db.q('SELECT ref, driver_id FROM booking_declines')).map(x => x.ref + '|' + x.driver_id));
  for (const b of waiting.sort((a, c) => a.pickupAt.localeCompare(c.pickupAt))) {
    // online drivers who did not decline it: car of the booked class first, then the nearest known position, then rating;
    // a driver who already has an overlapping trip is skipped (the assign refuses it)
    const far = d => km(d.loc, b.pickupGeo) ?? 1e6;
    const order = pool.filter(d => !declined.has(b.ref + '|' + d.id))
      .sort((x, y) => Number(!!(y.car && y.car.use === b.classId)) - Number(!!(x.car && x.car.use === b.classId)) || far(x) - far(y) || y.rating - x.rating);
    if (!pool.length) break;
    for (const d of order) {
      try { await assign(b.ref, d.id); } catch (e) { if (e.status === 409) continue; throw e; }
      done.push({ ref: b.ref, driver: d.name });
      pool.splice(pool.indexOf(d), 1);
      break;
    }
  }
  return done;
}

module.exports = { dispatch, assign, autoAssign };
