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
  // each driver's running trips, so the page can show who is busy at a booking's time (the assign refuses overlaps)
  const busy = await db.q("SELECT ref, driver_id, pickup_at, hours FROM bookings WHERE driver_id IS NOT NULL AND status IN ('assigned', 'confirmed', 'on_way') AND pickup_at > ?",
    [new Date(Date.now() - 24 * 3600e3)]);
  const tripsOf = id => busy.filter(t => t.driver_id === id).map(t => ({ ref: t.ref, pickupAt: new Date(t.pickup_at).toISOString(), hours: t.hours ? Number(t.hours) : null }));
  const drivers = P.drivers.map(d => ({ ...publicDriver(d), car: P.car.get(d.carId) || undefined, trips: tripsOf(d.id) }))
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
  const given = new Map(); // driver id → trips given in this run
  // a driver who declined a job in the app is not given it again
  const declined = new Set((await db.q('SELECT ref, driver_id FROM booking_declines')).map(x => x.ref + '|' + x.driver_id));
  for (const b of waiting.sort((a, c) => a.pickupAt.localeCompare(c.pickupAt))) {
    // online drivers who did not decline it: car of the booked class first, then fewest trips given in this run
    // (spreads the work), then the nearest known position, then rating. A driver can get several trips as long as
    // they do not overlap: one that would overlap is skipped (the assign refuses it with 409).
    const far = d => km(d.loc, b.pickupGeo) ?? 1e6;
    const order = pool.filter(d => !declined.has(b.ref + '|' + d.id))
      .sort((x, y) => Number(!!(y.car && y.car.use === b.classId)) - Number(!!(x.car && x.car.use === b.classId))
        || (given.get(x.id) || 0) - (given.get(y.id) || 0) || far(x) - far(y) || y.rating - x.rating);
    if (!pool.length) break;
    for (const d of order) {
      try { await assign(b.ref, d.id); } catch (e) { if (e.status === 409) continue; throw e; }
      done.push({ ref: b.ref, driver: d.name });
      given.set(d.id, (given.get(d.id) || 0) + 1);
      break;
    }
  }
  return done;
}

module.exports = { dispatch, assign, autoAssign };
