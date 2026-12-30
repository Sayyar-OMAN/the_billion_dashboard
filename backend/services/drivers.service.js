/** Drivers: list with KPIs, add / edit (car, status, document expiry, app PIN), review uploaded documents. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const trips = require('../lib/trips');
const auth = require('../lib/auth');
const { key8, newId } = require('../lib/util');
const { txt, isDate } = require('./input');
const { loadPeople, publicDriver } = require('./common.service');

const PHONE = /^\+?[0-9 ]{8,16}$/;
const PIN = /^\d{4,6}$/;

async function getDriver(id) {
  const r = await db.one('SELECT * FROM drivers WHERE id = ?', [id]);
  return r && rows.driver(r, await db.q('SELECT * FROM driver_documents WHERE driver_id = ?', [id]));
}

async function drivers() {
  const P = await loadPeople();
  const list = P.drivers.map(d => ({ ...publicDriver(d), car: P.car.get(d.carId) || undefined }));
  return {
    list,
    kpi: {
      total: list.length, onTrip: list.filter(d => d.status === 'on_trip').length,
      available: list.filter(d => d.status === 'available').length,
      rating: list.length ? (list.reduce((t, d) => t + d.rating, 0) / list.length).toFixed(1) : '—'
    },
    cars: P.cars
  };
}

async function addDriver(b) {
  const name = txt(b.name, 60), phone = txt(b.phone, 20);
  if (!name || !PHONE.test(phone)) throw new Error('Name and a valid mobile are required');
  if (await db.one('SELECT id FROM drivers WHERE phone_key = ?', [key8(phone)])) throw new Error('A driver with this mobile already exists');
  const pin = String(b.pin || '').trim();
  if (pin && !PIN.test(pin)) throw new Error('PIN must be 4 to 6 digits');
  const carId = b.carId && await db.one('SELECT id FROM cars WHERE id = ?', [b.carId]) ? b.carId : null;
  const id = newId('d');
  const date = v => (isDate(v) ? v : null);
  await db.tx(async c => {
    if (carId) await c.run('UPDATE drivers SET car_id = NULL WHERE car_id = ?', [carId]);
    await c.run(`INSERT INTO drivers (id, name, phone, phone_key, status, car_id, rating, trips_week, docs, doc_note, distance_km, licence_expiry, permit_expiry, pin)
      VALUES (?, ?, ?, ?, 'off', ?, 5, 0, 'valid', '', 10, ?, ?, ?)`, [id, name, phone, key8(phone), carId, date(b.licenceExpiry), date(b.permitExpiry), pin ? auth.hashPassword(pin) : null]);
    await trips.log(c, 'driver', `${name} added`);
  });
  return { driver: publicDriver(await getDriver(id)) };
}

async function editDriver(id, b) {
  const d = await getDriver(id);
  if (!d) throw new Error('Driver not found');
  const set = {};
  if (b.name !== undefined) { const n = txt(b.name, 60); if (!n) throw new Error('Name is required'); set.name = n; }
  if (b.phone !== undefined) {
    const p = txt(b.phone, 20); if (!PHONE.test(p)) throw new Error('Please enter a valid mobile');
    if (await db.one('SELECT id FROM drivers WHERE phone_key = ? AND id <> ?', [key8(p), id])) throw new Error('A driver with this mobile already exists');
    set.phone = p; set.phone_key = key8(p);
  }
  let freeCar = null;
  if (b.carId !== undefined) {
    if (b.carId && !await db.one('SELECT id FROM cars WHERE id = ?', [b.carId])) throw new Error('Car not found');
    if (b.carId) freeCar = b.carId;
    set.car_id = b.carId || null;
  }
  if (b.status !== undefined) {
    if (!['available', 'off'].includes(b.status)) throw new Error('Unknown status');
    if (d.status === 'on_trip') throw new Error('The driver is on a trip');
    set.status = b.status;
  }
  const exp = { licenceExpiry: d.licenceExpiry, permitExpiry: d.permitExpiry };
  for (const [k, col] of [['licenceExpiry', 'licence_expiry'], ['permitExpiry', 'permit_expiry']]) {
    if (b[k] !== undefined) { exp[k] = isDate(b[k]) ? b[k] : ''; set[col] = exp[k] || null; }
  }
  // documents: renew within 30 days → "expiring"
  const soon = [exp.licenceExpiry, exp.permitExpiry].filter(Boolean).map(x => Math.ceil((new Date(x) - Date.now()) / 86400e3)).sort((a, c) => a - c)[0];
  if (soon !== undefined) { set.docs = soon <= 30 ? 'expiring' : 'valid'; set.doc_note = soon <= 30 ? `permit:${Math.max(0, soon)}` : ''; }
  let pinChanged = false;
  if (b.pin !== undefined && String(b.pin).trim()) {
    if (!PIN.test(String(b.pin).trim())) throw new Error('PIN must be 4 to 6 digits');
    set.pin = auth.hashPassword(String(b.pin).trim());
    pinChanged = true;
  }
  await db.tx(async c => {
    if (freeCar) await c.run('UPDATE drivers SET car_id = NULL WHERE car_id = ? AND id <> ?', [freeCar, id]);
    const keys = Object.keys(set);
    if (keys.length) await c.run(`UPDATE drivers SET ${keys.map(k => `\`${k}\` = ?`).join(', ')} WHERE id = ?`, [...keys.map(k => set[k]), id]);
    if (pinChanged) await trips.log(c, 'driver', `${set.name || d.name}: app PIN changed`);
  });
  return { driver: publicDriver(await getDriver(id)) };
}

async function reviewDocument(driverId, type, status) {
  const d = await getDriver(driverId);
  const doc = d && d.documents[type];
  if (!doc) throw new Error('Document not found');
  const st = status === 'valid' ? 'valid' : 'rejected';
  await db.tx(async c => {
    await c.run('UPDATE driver_documents SET status = ?, reviewed_at = ? WHERE driver_id = ? AND type = ?', [st, new Date(), driverId, type]);
    if (st === 'valid' && doc.expiry) {
      if (type === 'licence') await c.run('UPDATE drivers SET licence_expiry = ? WHERE id = ?', [doc.expiry, driverId]);
      if (type === 'permit') await c.run('UPDATE drivers SET permit_expiry = ? WHERE id = ?', [doc.expiry, driverId]);
    }
    await trips.log(c, 'driver', `${d.name}: ${type} ${st === 'valid' ? 'approved' : 'rejected'}`);
  });
  return {};
}

/** file id of a driver's document photo, or null */
async function documentFileId(driverId, type) {
  const r = await db.one('SELECT file_id FROM driver_documents WHERE driver_id = ? AND type = ?', [driverId, type]);
  return r && r.file_id;
}

module.exports = { drivers, addDriver, editDriver, reviewDocument, documentFileId };
