/**
 * Dashboard v2 — fleet, drivers, messages and settings actions.
 * Cars: add / edit with photo. Drivers: add / edit, car, status, documents, app PIN, last location.
 * Messages: website contact form inbox. Settings: change the signed-in user's password.
 */
const store = require('./store');
const data = require('./data');
const auth = require('./auth');
const media = require('./media');

const USES = ['first', 'business', 'van', 'rental'];
const CAR_STATUS = ['available', 'in_use', 'maintenance'];
const txt = (v, max = 80) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
const int = (v, min = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= min ? n : null; };

/** fill in stock photos for cars without one (run once at start) */
function ensure() {
  const db = store.get();
  let changed = false;
  for (const c of db.cars) if (!c.photo) { c.photo = media.stockPhoto(c.model, c.use); changed = true; }
  if (!db.messages) { db.messages = []; changed = true; }
  if (changed) store.save();
}

function addCar(b) {
  const db = store.get();
  const model = txt(b.model, 60), plate = txt(b.plate, 12).toUpperCase();
  if (!model || !plate) throw new Error('Model and plate are required');
  if (db.cars.some(c => c.plate.replace(/\s/g, '') === plate.replace(/\s/g, ''))) throw new Error('A car with this plate already exists');
  const km = int(b.km) ?? 0;
  const use = USES.includes(b.use) ? b.use : 'rental';
  const car = {
    id: 'c' + Date.now().toString(36), model, use, plate, km, year: int(b.year, 1990) || new Date().getFullYear(),
    color: txt(b.color, 20), seats: int(b.seats, 1) || (use === 'van' ? 6 : 3), status: 'available',
    serviceDueKm: Math.ceil((km + 1) / 10000) * 10000, serviceNote: '', photo: ''
  };
  car.photo = b.photo ? media.saveCarPhoto(car.id, b.photo) : media.stockPhoto(model, use);
  db.cars.push(car);
  data.log('car', `${car.model} (${car.plate}) added`);
  store.save();
  return { car };
}

function editCar(id, b) {
  const db = store.get();
  const car = db.cars.find(c => c.id === id);
  if (!car) throw new Error('Car not found');
  if (b.status !== undefined) {
    if (!CAR_STATUS.includes(b.status)) throw new Error('Unknown status');
    car.status = b.status;
    if (car.status !== 'maintenance' && car.serviceNote === 'service_today') { car.serviceNote = ''; car.serviceDueKm = Math.ceil((car.km + 1) / 10000) * 10000 + 10000; }
  }
  if (b.model !== undefined) { const m = txt(b.model, 60); if (!m) throw new Error('Model is required'); car.model = m; }
  if (b.plate !== undefined) {
    const p = txt(b.plate, 12).toUpperCase(); if (!p) throw new Error('Plate is required');
    if (db.cars.some(c => c.id !== id && c.plate.replace(/\s/g, '') === p.replace(/\s/g, ''))) throw new Error('A car with this plate already exists');
    car.plate = p;
  }
  if (b.use !== undefined && USES.includes(b.use)) car.use = b.use;
  if (b.year !== undefined && int(b.year, 1990)) car.year = int(b.year, 1990);
  if (b.km !== undefined && int(b.km) !== null) car.km = int(b.km);
  if (b.serviceDueKm !== undefined && int(b.serviceDueKm) !== null) car.serviceDueKm = int(b.serviceDueKm);
  if (b.color !== undefined) car.color = txt(b.color, 20);
  if (b.seats !== undefined && int(b.seats, 1)) car.seats = int(b.seats, 1);
  if (b.photo) {
    const old = car.photo;
    car.photo = media.saveCarPhoto(car.id, b.photo);
    media.removeCarPhoto(old);
  } else if (b.removePhoto) {
    media.removeCarPhoto(car.photo);
    car.photo = media.stockPhoto(car.model, car.use);
  }
  store.save();
  return { car };
}

function addDriver(b) {
  const db = store.get();
  const name = txt(b.name, 60), phone = txt(b.phone, 20);
  if (!name || !/^\+?[0-9 ]{8,16}$/.test(phone)) throw new Error('Name and a valid mobile are required');
  if (db.drivers.some(d => d.phone.replace(/\D/g, '').endsWith(phone.replace(/\D/g, '').slice(-8)))) throw new Error('A driver with this mobile already exists');
  const pin = String(b.pin || '').trim();
  if (pin && !/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4 to 6 digits');
  const d = {
    id: 'd' + Date.now().toString(36), name, phone, status: 'off', carId: db.cars.some(c => c.id === b.carId) ? b.carId : '',
    rating: 5, tripsWeek: 0, docs: 'valid', docNote: '', distanceKm: 10, licenceExpiry: txt(b.licenceExpiry, 10), permitExpiry: txt(b.permitExpiry, 10)
  };
  if (pin) d.pin = auth.hashPassword(pin);
  db.drivers.push(d);
  data.log('driver', `${d.name} added`);
  store.save();
  return { driver: { ...d, pin: undefined } };
}

function editDriver(id, b) {
  const db = store.get();
  const d = db.drivers.find(x => x.id === id);
  if (!d) throw new Error('Driver not found');
  if (b.name !== undefined) { const n = txt(b.name, 60); if (!n) throw new Error('Name is required'); d.name = n; }
  if (b.phone !== undefined) { const p = txt(b.phone, 20); if (!/^\+?[0-9 ]{8,16}$/.test(p)) throw new Error('Please enter a valid mobile'); d.phone = p; }
  if (b.carId !== undefined) {
    if (b.carId && !db.cars.some(c => c.id === b.carId)) throw new Error('Car not found');
    const other = b.carId && db.drivers.find(x => x.id !== id && x.carId === b.carId);
    if (other) other.carId = '';
    d.carId = b.carId || '';
  }
  if (b.status !== undefined) {
    if (!['available', 'off'].includes(b.status)) throw new Error('Unknown status');
    if (d.status === 'on_trip') throw new Error('The driver is on a trip');
    d.status = b.status;
  }
  for (const k of ['licenceExpiry', 'permitExpiry']) if (b[k] !== undefined) d[k] = /^\d{4}-\d{2}-\d{2}$/.test(b[k]) ? b[k] : '';
  // documents: renew within 30 days → "expiring"
  const soon = [d.licenceExpiry, d.permitExpiry].filter(Boolean).map(x => Math.ceil((new Date(x) - Date.now()) / 86400e3)).sort((a, c) => a - c)[0];
  if (soon !== undefined) { d.docs = soon <= 30 ? 'expiring' : 'valid'; d.docNote = soon <= 30 ? `permit:${Math.max(0, soon)}` : ''; }
  if (b.pin !== undefined && String(b.pin).trim()) {
    if (!/^\d{4,6}$/.test(String(b.pin).trim())) throw new Error('PIN must be 4 to 6 digits');
    d.pin = auth.hashPassword(String(b.pin).trim());
    data.log('driver', `${d.name}: app PIN changed`);
  }
  store.save();
  return { driver: { ...d, pin: undefined } };
}

/* ---------- messages (website contact form) ---------- */
function messages() {
  const list = (store.get().messages || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { list, open: list.filter(m => !m.done).length };
}
function setMessageDone(id, done) {
  const m = (store.get().messages || []).find(x => x.id === id);
  if (!m) throw new Error('Message not found');
  m.done = !!done;
  store.save();
  return { message: m };
}

/* ---------- settings ---------- */
function changePassword(user, b) {
  const db = store.get();
  const u = db.users.find(x => x.id === user.id);
  if (!u || !auth.checkPassword(String(b.current || ''), u.password)) throw new Error('Your current password is not correct');
  const next = String(b.next || '');
  if (next.length < 10) throw new Error('Use at least 10 characters');
  if (next !== String(b.confirm || '')) throw new Error('The new passwords do not match');
  u.password = auth.hashPassword(next);
  data.log('settings', `${u.email}: password changed`);
  store.save();
  return {};
}

module.exports = { ensure, addCar, editCar, addDriver, editDriver, messages, setMessageDone, changePassword };
