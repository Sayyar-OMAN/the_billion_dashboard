/**
 * Driver app API (v2) — mounted at /api/driver, plus public trip tracking for the rider app.
 *
 *   POST  /api/driver/login            { mobile, pin }            → { token, driver }
 *   GET   /api/driver/me                                          → driver, car, today's numbers
 *   PATCH /api/driver/status           { online }                 → go online / offline
 *   GET   /api/driver/jobs                                        → { offers, current, upcoming }
 *   POST  /api/driver/jobs/:ref/accept
 *   POST  /api/driver/jobs/:ref/decline
 *   POST  /api/driver/jobs/:ref/step   { step: on_way | arrived | on_board | completed }
 *   POST  /api/driver/location         { lat, lng }
 *   GET   /api/driver/earnings                                    → today, week, month, due, trips
 *   GET   /api/driver/schedule                                    → assigned jobs, next 14 days
 *   GET   /api/public/track/:ref                                  → status, step, chauffeur, car, location (rider app)
 *
 * Auth: "Authorization: Bearer <token>" from /login. Driver PIN: set `pin` on the driver (hashed);
 * until one is set, the PIN is the last 4 digits of the driver's mobile (change this before launch).
 */
const express = require('express');
const store = require('./store');
const data = require('./data');
const auth = require('./auth');
const app = require('../config/app');

const router = express.Router();
const r3 = n => Math.round(n * 1000) / 1000;
const digits = s => String(s || '').replace(/\D/g, '');
const STEPS = ['accepted', 'on_way', 'arrived', 'on_board', 'completed'];

const attempts = new Map();
router.post('/login', (req, res) => {
  const key = req.ip, now = Date.now();
  const list = (attempts.get(key) || []).filter(x => now - x < 15 * 60e3);
  if (list.length >= 8) return res.status(429).json({ ok: false, error: 'Too many attempts. Try again later.' });
  const mobile = digits(req.body?.mobile), pin = String(req.body?.pin || '');
  const d = store.get().drivers.find(x => digits(x.phone).endsWith(mobile.slice(-8)) && mobile.length >= 8);
  const good = d && (d.pin ? auth.checkPassword(pin, d.pin) : pin === digits(d.phone).slice(-4));
  if (!good) { list.push(now); attempts.set(key, list); return res.status(401).json({ ok: false, error: 'Wrong mobile number or PIN.' }); }
  attempts.delete(key);
  res.json({ ok: true, token: auth.makeToken('drv:' + d.id), driver: { id: d.id, name: d.name } });
});

// everything below needs a driver token
router.use((req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
  const id = m && auth.readToken(m[1]);
  const driver = id && id.startsWith('drv:') && store.get().drivers.find(d => d.id === id.slice(4));
  if (!driver) return res.status(401).json({ ok: false, error: 'Signed out' });
  req.driver = driver;
  next();
});

const wrap = fn => (req, res) => { try { res.json({ ok: true, ...(fn(req) || {}) }); } catch (e) { res.status(400).json({ ok: false, error: e.message }); } };

function guestOf(b) {
  const m = /Guest:\s*([^·(]+)/.exec(b.notes || '');
  return m ? m[1].trim() : '';
}

function job(b, driver) {
  const db = store.get();
  const c = db.customers.find(x => x.id === b.customerId);
  const cls = db.pricing.transfer.find(x => x.id === b.classId);
  const guest = guestOf(b);
  return {
    ref: b.ref, service: b.service, label: b.label, classId: b.classId, className: cls ? cls.name.en || cls.name : '',
    pickup: b.pickup, dropoff: b.dropoff, pickupAt: b.pickupAt, flight: b.flight || '', hours: b.hours || null,
    pickupGeo: b.pickupGeo || null, dropoffGeo: b.dropoffGeo || null,
    freeWait: b.label === 'airport' || b.flight || b.service === 'airport' ? 60 : 15, noShow: !!b.noShow,
    nameSign: guest || c?.name || '', bookedBy: guest ? (c?.name || '') : '', customerMobile: c?.mobile || '',
    notes: b.notes || '', price: b.amount || 0, earn: r3((b.amount || 0) * app.driverShare),
    status: b.status, step: b.tripStep || (b.status === 'on_way' ? 'on_way' : b.driverId ? 'accepted' : null), times: b.tripTimes || {},
    classMatch: !!(driver && db.cars.find(x => x.id === driver.carId)?.use === b.classId)
  };
}

router.get('/me', wrap(req => {
  const db = store.get(), d = req.driver;
  const car = db.cars.find(c => c.id === d.carId) || null;
  const today = data.todayKey();
  const done = db.bookings.filter(b => b.driverId === d.id && b.status === 'completed' && data.dayKey(b.pickupAt) === today);
  return {
    driver: { id: d.id, name: d.name, phone: d.phone, rating: d.rating, status: d.status, tripsWeek: d.tripsWeek, docs: d.docs, docNote: d.docNote },
    car: car && { model: car.model, plate: car.plate, year: car.year, use: car.use, km: car.km },
    today: { trips: done.length, earn: r3(done.reduce((t, b) => t + (b.amount || 0), 0) * app.driverShare) }
  };
}));

router.patch('/status', wrap(req => {
  const d = req.driver;
  if (d.status === 'on_trip') throw new Error('Finish the current trip first');
  d.status = req.body?.online ? 'available' : 'off';
  data.log('driver', `${d.name} is ${d.status === 'off' ? 'offline' : 'online'}`);
  store.save();
  return { status: d.status };
}));

router.get('/jobs', wrap(req => {
  const db = store.get(), d = req.driver;
  const declined = db.declines || {};
  const soon = Date.now() - 2 * 3600e3;
  const mine = db.bookings.filter(b => b.driverId === d.id && !['completed', 'cancelled'].includes(b.status));
  const current = mine.find(b => b.status === 'on_way') || null;
  const upcoming = mine.filter(b => b !== current).sort((a, b) => a.pickupAt.localeCompare(b.pickupAt));
  const offers = d.status === 'available'
    ? db.bookings.filter(b => b.status === 'awaiting' && data.needsDriver(b) && new Date(b.pickupAt) > soon && !(declined[b.ref] || []).includes(d.id))
      .sort((a, b) => a.pickupAt.localeCompare(b.pickupAt)).slice(0, 5).map(b => job(b, d))
      .sort((a, b) => Number(b.classMatch) - Number(a.classMatch))
    : [];
  return { offers, current: current && job(current, d), upcoming: upcoming.map(b => job(b, d)), online: d.status !== 'off' };
}));

router.post('/jobs/:ref/accept', wrap(req => {
  const d = req.driver;
  const b = store.get().bookings.find(x => x.ref === req.params.ref);
  if (!b) throw new Error('Booking not found');
  if (b.driverId && b.driverId !== d.id) throw new Error('Another chauffeur took this job');
  data.assign(b.ref, d.id);
  b.tripTimes = { ...(b.tripTimes || {}), accepted: new Date().toISOString() };
  b.tripStep = 'accepted';
  store.save();
  return { job: job(b, d) };
}));

router.post('/jobs/:ref/decline', wrap(req => {
  const db = store.get();
  db.declines = db.declines || {};
  db.declines[req.params.ref] = [...new Set([...(db.declines[req.params.ref] || []), req.driver.id])];
  store.save();
  return {};
}));

router.post('/jobs/:ref/step', wrap(req => {
  const d = req.driver, step = req.body?.step;
  const b = store.get().bookings.find(x => x.ref === req.params.ref && x.driverId === d.id);
  if (!b) throw new Error('Booking not found');
  if (!STEPS.includes(step) || step === 'accepted') throw new Error('Unknown step');
  if (STEPS.indexOf(step) <= STEPS.indexOf(b.tripStep || 'accepted')) throw new Error('This step is already done');
  if (step === 'on_way' || (b.status !== 'on_way' && step !== 'completed')) data.setStatus(b.ref, 'on_way');
  if (step === 'completed') data.setStatus(b.ref, 'completed');
  b.tripStep = step;
  b.tripTimes = { ...(b.tripTimes || {}), [step]: new Date().toISOString() };
  data.log('trip', `${b.ref}: ${step.replace('_', ' ')} (${d.name})`);
  store.save();
  return { job: job(b, d) };
}));

router.post('/location', wrap(req => {
  const lat = Number(req.body?.lat), lng = Number(req.body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Invalid location');
  req.driver.loc = { lat, lng, at: new Date().toISOString() };
  store.save();
  return {};
}));

router.get('/earnings', wrap(req => {
  const db = store.get(), d = req.driver;
  const share = app.driverShare;
  const done = db.bookings.filter(b => b.driverId === d.id && (b.status === 'completed' || b.noShow)).sort((a, b) => b.pickupAt.localeCompare(a.pickupAt));
  const today = data.todayKey(), weekStart = data.addDays(today, -6), month = today.slice(0, 7);
  const tot = list => r3(list.reduce((t, b) => t + (b.amount || 0), 0) * share);
  const since = db.meta.lastDriverPayout || '1970-01-01';
  return {
    share,
    today: tot(done.filter(b => data.dayKey(b.pickupAt) === today)),
    week: tot(done.filter(b => data.dayKey(b.pickupAt) >= weekStart && data.dayKey(b.pickupAt) <= today)),
    month: tot(done.filter(b => data.dayKey(b.pickupAt).slice(0, 7) === month)),
    due: tot(done.filter(b => b.pickupAt > since)),
    lastPayout: db.meta.lastDriverPayout || null,
    days: Array.from({ length: 7 }, (_, i) => data.addDays(today, i - 6)).map(k => ({ day: k, earn: tot(done.filter(b => data.dayKey(b.pickupAt) === k)) })),
    trips: done.slice(0, 30).map(b => ({ ref: b.ref, at: b.pickupAt, route: [b.pickup, b.dropoff].filter(Boolean).join(' → '), label: b.label, earn: r3((b.amount || 0) * share) }))
  };
}));

router.get('/schedule', wrap(req => {
  const db = store.get(), d = req.driver;
  const until = Date.now() + 14 * 86400e3;
  const list = db.bookings.filter(b => b.driverId === d.id && ['assigned', 'confirmed', 'on_way'].includes(b.status) && new Date(b.pickupAt) < until)
    .sort((a, b) => a.pickupAt.localeCompare(b.pickupAt));
  return { jobs: list.map(b => job(b, d)) };
}));

/* ---------- public tracking for the rider app ---------- */
function publicTrack(req, res) {
  res.set('Access-Control-Allow-Origin', '*');
  const db = store.get();
  const b = db.bookings.find(x => x.ref === String(req.params.ref || '').toUpperCase());
  if (!b) return res.status(404).json({ ok: false, error: 'Booking not found' });
  const d = b.driverId && db.drivers.find(x => x.id === b.driverId);
  const car = d && db.cars.find(c => c.id === d.carId);
  const first = d ? d.name.split(' ')[0] + (d.name.split(' ').length > 1 ? ' ' + d.name.split(' ').slice(-1)[0][0] + '.' : '') : null;
  res.json({
    ok: true, ref: b.ref, status: b.status, step: b.tripStep || null, times: b.tripTimes || {},
    pickup: b.pickup, dropoff: b.dropoff, pickupAt: b.pickupAt, flight: b.flight || '',
    pickupGeo: b.pickupGeo ? { lat: b.pickupGeo.lat, lng: b.pickupGeo.lng } : null,
    dropoffGeo: b.dropoffGeo ? { lat: b.dropoffGeo.lat, lng: b.dropoffGeo.lng } : null,
    chauffeur: d ? { name: first, rating: d.rating, initials: d.name.split(' ').map(w => w[0]).slice(0, 2).join('') } : null,
    car: car ? { model: car.model, plate: car.plate, year: car.year } : null,
    location: d && d.loc && ['on_way'].includes(b.status) ? d.loc : null
  });
}

require('./driverExtra')(router, wrap, job);

module.exports = { router, publicTrack };
