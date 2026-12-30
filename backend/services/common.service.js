/**
 * Loaders shared by the read models: people (customers, drivers, cars), bookings, the public shapes of customers and drivers,
 * list order, the "awaiting a driver" count, and the meta key/value table.
 */
const db = require('../lib/db');
const rows = require('../lib/rows');
const { needsDriver } = require('../lib/trips');
const { dayKey, todayKey } = require('../lib/util');

async function loadPeople() {
  const [customers, drivers, docs, cars] = await Promise.all([
    db.q('SELECT * FROM customers'), db.q('SELECT * FROM drivers ORDER BY id'), db.q('SELECT * FROM driver_documents'), db.q('SELECT * FROM cars ORDER BY created_at, id')
  ]);
  const docsOf = id => docs.filter(d => d.driver_id === id);
  const C = customers.map(rows.customer), D = drivers.map(r => rows.driver(r, docsOf(r.id))), K = cars.map(rows.car);
  return { customers: C, drivers: D, cars: K, cust: new Map(C.map(c => [c.id, c])), drv: new Map(D.map(d => [d.id, d])), car: new Map(K.map(c => [c.id, c])) };
}
const publicCustomer = c => (c ? { ...c, password: undefined } : c);
const publicDriver = d => (d ? { ...d, pin: undefined, hasPin: !!d.pin } : d);

async function loadBookings(where = '1', params = []) {
  return (await db.q(`SELECT * FROM bookings WHERE ${where}`, params)).map(rows.booking);
}

/** booking → booking with its customer, driver and flags (people loaded once with loadPeople) */
function enrichWith(P) {
  return b => {
    const driver = b.driverId ? P.drv.get(b.driverId) || null : null;
    return { ...b, customer: publicCustomer(P.cust.get(b.customerId)), driver: publicDriver(driver), needsDriver: needsDriver(b), isToday: dayKey(b.pickupAt) === todayKey() };
  };
}

function sortList(list) {
  const t = todayKey();
  const done = x => ['completed', 'cancelled'].includes(x.status);
  return list.sort((a, b) => {
    // today and upcoming first (by time), then history (newest first)
    const aKey = dayKey(a.pickupAt) >= t, bKey = dayKey(b.pickupAt) >= t;
    if (aKey !== bKey) return aKey ? -1 : 1;
    if (aKey && done(a) !== done(b)) return done(a) ? 1 : -1;
    return aKey ? a.pickupAt.localeCompare(b.pickupAt) : b.pickupAt.localeCompare(a.pickupAt);
  });
}

const awaitingWhere = "status = 'awaiting' AND pickup_at > ? AND service <> 'rental' AND (service <> 'airport' OR class_id <> '')";
async function awaitingCount() {
  const r = await db.one(`SELECT COUNT(*) n FROM bookings WHERE ${awaitingWhere}`, [new Date(Date.now() - 2 * 3600e3)]);
  return r.n;
}

async function getMeta(k) { const r = await db.one('SELECT v FROM meta WHERE k = ?', [k]); return r ? r.v : null; }
async function setMeta(c, k, v) { await c.run('INSERT INTO meta (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [k, String(v)]); }

module.exports = { loadPeople, publicCustomer, publicDriver, loadBookings, enrichWith, sortList, awaitingWhere, awaitingCount, getMeta, setMeta };
