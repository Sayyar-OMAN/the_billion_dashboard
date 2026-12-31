/**
 * Business rules that change a booking, shared by the dashboard, driver and passenger backends.
 * Every function takes `c` = the db module or a transaction connection (both have q / one / run).
 */
const rows = require('./rows');

const STATUS = ['awaiting', 'assigned', 'confirmed', 'on_way', 'completed', 'cancelled'];
const needsDriver = b => b.service !== 'rental' && (b.service !== 'airport' || !!b.classId);
const CLASS_OF_USE = { first: 'S-Class', business: 'E-Class', van: 'V-Class' };

async function log(c, type, text) {
  await c.run('INSERT INTO activity (type, text) VALUES (?, ?)', [type, String(text).slice(0, 300)]);
}

async function getBooking(c, ref, lock = false) {
  return rows.booking(await c.one(`SELECT * FROM bookings WHERE ref = ?${lock ? ' FOR UPDATE' : ''}`, [ref]));
}

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const FINAL = ['completed', 'cancelled'];

/** Staff status change, with the order a trip can follow:
 *  completed / cancelled are final; "on the way" and "completed" need a driver (unless the service has none);
 *  back to "waiting for a driver" (removes the driver) only before the trip starts. */
async function setStatus(c, ref, status) {
  const b = await getBooking(c, ref, true);
  if (!b) throw fail('Booking not found', 404);
  if (!STATUS.includes(status)) throw fail('Unknown status');
  if (status === b.status) return b;
  if (FINAL.includes(b.status)) throw fail(`This booking is already ${b.status}: it cannot be changed`, 409);
  if (['on_way', 'completed'].includes(status) && needsDriver(b) && !b.driverId) throw fail('Assign a driver first', 409);
  if (status === 'awaiting' && (b.status === 'on_way' || (b.tripStep && b.tripStep !== 'accepted'))) throw fail('The trip has started: the driver cannot be removed now', 409);
  if (status === 'assigned' && !b.driverId) throw fail('Assign a driver first', 409);
  const d = b.driverId ? await c.one('SELECT id, car_id FROM drivers WHERE id = ? FOR UPDATE', [b.driverId]) : null;
  if (status === 'on_way' && d) {
    await c.run("UPDATE drivers SET status = 'on_trip' WHERE id = ?", [d.id]);
    if (d.car_id) await c.run("UPDATE cars SET status = 'in_use' WHERE id = ?", [d.car_id]);
  }
  if (['completed', 'cancelled'].includes(status) && d) {
    await c.run(`UPDATE drivers SET status = 'available'${status === 'completed' ? ', trips_week = trips_week + 1' : ''} WHERE id = ?`, [d.id]);
    if (d.car_id) await c.run("UPDATE cars SET status = 'available' WHERE id = ? AND status = 'in_use'", [d.car_id]);
  }
  const set = ['status = ?'], vals = [status];
  if (status === 'cancelled' && b.status !== 'cancelled') {
    set.push('refund = amount', 'amount = 0', "pay_status = IF(pay_status = 'paid', 'refunded', pay_status)");
  }
  if (status === 'awaiting') set.push('driver_id = NULL', 'trip_step = NULL', 'trip_times = NULL');
  // when it finished (payouts count trips by this time — a trip closed on the dashboard before its planned pickup is paid once)
  if (status === 'completed' && !b.tripTimes?.completed) { set.push("trip_times = JSON_SET(COALESCE(trip_times, JSON_OBJECT()), '$.completed', ?)"); vals.push(new Date().toISOString()); }
  await c.run(`UPDATE bookings SET ${set.join(', ')} WHERE ref = ?`, [...vals, ref]);
  await log(c, 'status', `${ref} → ${status}`);
  return getBooking(c, ref);
}

async function assign(c, ref, driverId) {
  const b = await getBooking(c, ref, true);
  const d = await c.one('SELECT * FROM drivers WHERE id = ? FOR UPDATE', [driverId]);
  if (!b || !d) throw Object.assign(new Error('Booking or driver not found'), { status: 404 });
  if (d.status !== 'available') throw new Error('Driver is not available');
  const car = d.car_id ? await c.one('SELECT model, car_use FROM cars WHERE id = ?', [d.car_id]) : null;
  const vehicle = car ? CLASS_OF_USE[car.car_use] || car.model : b.vehicle;
  const status = ['awaiting', 'confirmed'].includes(b.status) ? 'assigned' : b.status;
  await c.run('UPDATE bookings SET driver_id = ?, vehicle = ?, status = ? WHERE ref = ?', [d.id, vehicle, status, ref]);
  await log(c, 'assign', `${ref} → ${d.name}`);
  return getBooking(c, ref);
}

// how long a booking keeps its driver busy (by-the-hour: its hours; anything else: 2 hours)
const busyMs = x => (Number(x.hours) > 0 ? Number(x.hours) : 2) * 3600e3;
const muscatDay = iso => new Date(new Date(iso).getTime() + 4 * 3600e3).toISOString().slice(0, 10);

/** Staff assigns (or changes) the driver of a booking.
 *  Any driver may get a later trip (online, on another trip or offline: the trip waits in their app),
 *  but not one that overlaps a trip they already have, and not when their licence or permit ends before the pickup day.
 *  The driver can be changed until the trip starts (step "on the way"). */
async function staffAssign(c, ref, driverId) {
  const b = await getBooking(c, String(ref || ''), true);
  if (!b) throw fail('Booking not found', 404);
  const d = await c.one('SELECT * FROM drivers WHERE id = ? FOR UPDATE', [String(driverId || '')]);
  if (!d) throw fail('Driver not found', 404);
  if (!needsDriver(b)) throw fail('This booking does not need a driver');
  if (FINAL.includes(b.status)) throw fail(`This booking is already ${b.status}`, 409);
  if (b.status === 'on_way' || (b.tripStep && b.tripStep !== 'accepted')) throw fail('The trip has started: the driver cannot be changed now', 409);
  if (b.driverId === d.id) return b;
  const day = muscatDay(b.pickupAt);
  if (d.licence_expiry && String(d.licence_expiry).slice(0, 10) < day) throw fail(`${d.name}'s licence ends before this trip`, 409);
  if (d.permit_expiry && String(d.permit_expiry).slice(0, 10) < day) throw fail(`${d.name}'s permit ends before this trip`, 409);
  const start = new Date(b.pickupAt).getTime(), end = start + busyMs(b);
  const others = await c.q("SELECT ref, pickup_at, hours FROM bookings WHERE driver_id = ? AND ref <> ? AND status IN ('assigned', 'confirmed', 'on_way')", [d.id, b.ref]);
  const clash = others.find(o => { const s0 = new Date(o.pickup_at).getTime(); return s0 < end && start < s0 + busyMs(o); });
  if (clash) {
    const at = new Date(new Date(clash.pickup_at).getTime() + 4 * 3600e3).toISOString();
    throw fail(`${d.name} already has ${clash.ref} at ${at.slice(11, 16)} on ${at.slice(0, 10)}`, 409);
  }
  const prev = b.driverId ? await c.one('SELECT name FROM drivers WHERE id = ?', [b.driverId]) : null;
  const car = d.car_id ? await c.one('SELECT model, car_use FROM cars WHERE id = ?', [d.car_id]) : null;
  const vehicle = car ? CLASS_OF_USE[car.car_use] || car.model : b.vehicle;
  const status = ['awaiting', 'confirmed', 'assigned'].includes(b.status) ? 'assigned' : b.status;
  // a new driver starts fresh: the previous driver's "accepted" step and times go away
  await c.run('UPDATE bookings SET driver_id = ?, vehicle = ?, status = ?, trip_step = NULL, trip_times = NULL WHERE ref = ?', [d.id, vehicle, status, b.ref]);
  await log(c, 'assign', prev ? `${b.ref}: ${prev.name} → ${d.name}` : `${b.ref} → ${d.name}`);
  return getBooking(c, b.ref);
}

module.exports = { STATUS, needsDriver, log, getBooking, setStatus, assign, staffAssign };
