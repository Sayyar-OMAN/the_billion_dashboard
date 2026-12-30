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

async function setStatus(c, ref, status) {
  const b = await getBooking(c, ref, true);
  if (!b) throw Object.assign(new Error('Booking not found'), { status: 404 });
  if (!STATUS.includes(status)) throw new Error('Unknown status');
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
  if (status === 'awaiting') set.push('driver_id = NULL', 'trip_step = NULL');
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

module.exports = { STATUS, needsDriver, log, getBooking, setStatus, assign };
