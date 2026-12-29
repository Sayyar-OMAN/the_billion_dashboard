/**
 * Passenger app API (v2) — mounted at /api/rider. Accounts are the dashboard's customers.
 *
 *   POST   /api/rider/register   { name, mobile, email, password, lang }  → { token, profile }
 *   POST   /api/rider/login      { mobile, password }                      → { token, profile }
 *   POST   /api/rider/forgot     { mobile }      → asks operations to reset the password (Messages)
 *   GET    /api/rider/support                    → concierge phone / WhatsApp
 *   --- with "Authorization: Bearer <token>" ---
 *   GET    /api/rider/me                         → profile
 *   PATCH  /api/rider/me         { name, email, lang, places, prefs }
 *   POST   /api/rider/password   { current, next }
 *   DELETE /api/rider/me         { password }    → closes the account (bookings stay for the records)
 *   GET    /api/rider/bookings                   → upcoming + past (pulls new website bookings first)
 *   POST   /api/rider/bookings/:ref/cancel       → free until 24 h before pickup
 *   POST   /api/rider/bookings/:ref/rate { stars, comment }
 *
 * Mobile numbers are not verified by SMS yet (needs an SMS provider) — see README.
 */
const crypto = require('crypto');
const express = require('express');
const store = require('./store');
const data = require('./data');
const auth = require('./auth');
const app = require('../config/app');

const router = express.Router();
const digits = s => String(s || '').replace(/\D/g, '');
const key8 = s => digits(s).slice(-8);
const clean = (v, n = 120) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const validEmail = v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const TOKEN_DAYS = 90;
const r3 = n => Math.round(n * 1000) / 1000;

// Rider tokens last 90 days (staff sessions keep their own, shorter, life)
function riderToken(id) {
  const v = `rid:${id}.${Date.now() + TOKEN_DAYS * 86400e3}`;
  const sig = crypto.createHmac('sha256', process.env.SESSION_SECRET || 'tb-dev').update(v).digest('base64url');
  return `${v}.${sig}`;
}
function readRiderToken(t) {
  const p = String(t || '').split('.');
  if (p.length !== 3) return null;
  const v = `${p[0]}.${p[1]}`;
  const good = crypto.createHmac('sha256', process.env.SESSION_SECRET || 'tb-dev').update(v).digest('base64url');
  if (p[2].length !== good.length || !crypto.timingSafeEqual(Buffer.from(p[2]), Buffer.from(good))) return null;
  if (Date.now() > +p[1] || !p[0].startsWith('rid:')) return null;
  return p[0].slice(4);
}

const findByMobile = m => store.get().customers.find(c => !c.closed && key8(c.mobile) === key8(m) && key8(m).length === 8);

function profile(c) {
  return {
    id: c.id, name: c.name, mobile: c.mobile, email: c.email || '', lang: c.lang || 'en', type: c.type || 'private',
    places: c.places || [], prefs: c.prefs || {}, memberSince: c.createdAt, trips: store.get().bookings.filter(b => b.customerId === c.id && b.status === 'completed').length
  };
}

const wrap = fn => async (req, res) => {
  try { res.json({ ok: true, ...((await fn(req)) || {}) }); } catch (e) { res.status(e.status || 400).json({ ok: false, error: e.message }); }
};
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });

// simple per-IP limiter for sign-in / sign-up / forgot
const hits = new Map();
function limit(req, max = 10) {
  const k = req.ip + req.path, now = Date.now();
  const list = (hits.get(k) || []).filter(t => now - t < 15 * 60e3);
  if (list.length >= max) throw fail('Too many attempts. Please try again in a few minutes.', 429);
  list.push(now); hits.set(k, list);
}

router.get('/support', (req, res) => res.json({ ok: true, phone: app.opsPhone, whatsapp: app.opsWhatsapp }));

router.post('/register', wrap(req => {
  limit(req);
  const b = req.body || {};
  const name = clean(b.name, 80), mobile = clean(b.mobile, 20), email = clean(b.email, 120).toLowerCase(), password = String(b.password || '');
  if (name.length < 2) throw fail('Please enter your full name.');
  if (!/^\+?[0-9 ]{8,16}$/.test(mobile)) throw fail('Please enter a valid mobile number.');
  if (!validEmail(email)) throw fail('Please enter a valid email address.');
  if (password.length < 8) throw fail('Use a password of at least 8 characters.');
  const db = store.get();
  let c = findByMobile(mobile);
  if (c && c.password) throw fail('An account with this mobile number already exists. Please sign in.', 409);
  if (c) {
    // booked before as a guest (website / phone) — the account takes over those bookings
    // The mobile is not verified by SMS yet, so older bookings of that number stay hidden until operations confirm
    // the person (set "verified": true on the customer) — new bookings from the app show straight away.
    Object.assign(c, { name, email: email || c.email || '', password: auth.hashPassword(password), type: c.type === 'guest' ? 'private' : c.type,
      lang: b.lang === 'ar' ? 'ar' : 'en', appSince: new Date().toISOString(), verified: false });
  } else {
    c = { id: 'u' + Date.now().toString(36), name, mobile, email, type: 'private', lang: b.lang === 'ar' ? 'ar' : 'en', pastBookings: 0, pastSpent: 0,
      password: auth.hashPassword(password), createdAt: new Date().toISOString(), source: 'app' };
    db.customers.push(c);
  }
  data.log('customer', `${c.name} created an app account`);
  store.save();
  return { token: riderToken(c.id), profile: profile(c) };
}));

router.post('/login', wrap(req => {
  limit(req);
  const c = findByMobile(req.body?.mobile);
  if (!c || !c.password || !auth.checkPassword(String(req.body?.password || ''), c.password)) throw fail('Wrong mobile number or password.', 401);
  return { token: riderToken(c.id), profile: profile(c) };
}));

router.post('/forgot', wrap(req => {
  limit(req, 3);
  const c = findByMobile(req.body?.mobile);
  if (c && c.password) {
    const db = store.get();
    db.messages = db.messages || [];
    db.messages.push({ id: 'pw-' + crypto.randomBytes(5).toString('hex'), name: c.name, mobile: c.mobile, email: c.email || '', interests: ['Password reset'],
      message: `${c.name} forgot the app password. Call the customer to confirm who they are, then set a temporary password from the Customers page.`, createdAt: new Date().toISOString(), done: false, source: 'app' });
    store.save();
  }
  return {}; // same answer either way, so the form does not reveal who has an account
}));

// everything below needs a rider token
router.use((req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
  const id = m && readRiderToken(m[1]);
  const c = id && store.get().customers.find(x => x.id === id && !x.closed && x.password);
  if (!c) return res.status(401).json({ ok: false, error: 'signed_out' });
  req.customer = c;
  next();
});

router.get('/me', wrap(req => ({ profile: profile(req.customer) })));

router.patch('/me', wrap(req => {
  const c = req.customer, b = req.body || {};
  if (b.name !== undefined) { const n = clean(b.name, 80); if (n.length < 2) throw fail('Please enter your full name.'); c.name = n; }
  if (b.email !== undefined) { const e = clean(b.email, 120).toLowerCase(); if (!validEmail(e)) throw fail('Please enter a valid email address.'); c.email = e; }
  if (b.lang !== undefined) c.lang = b.lang === 'ar' ? 'ar' : 'en';
  if (Array.isArray(b.places)) {
    c.places = b.places.slice(0, 10).map(p => ({
      label: clean(p.label, 30), address: clean(p.address, 200),
      geo: Number.isFinite(+p.geo?.lat) && Number.isFinite(+p.geo?.lng) ? { lat: +p.geo.lat, lng: +p.geo.lng } : null
    })).filter(p => p.label && p.address);
  }
  if (b.prefs && typeof b.prefs === 'object') {
    const p = b.prefs;
    c.prefs = {
      temperature: [18, 19, 20, 21, 22, 23, 24].includes(+p.temperature) ? +p.temperature : (c.prefs?.temperature || 21),
      quiet: !!p.quiet, water: p.water !== false, notes: clean(p.notes, 200)
    };
  }
  store.save();
  return { profile: profile(c) };
}));

router.post('/password', wrap(req => {
  const c = req.customer;
  if (!auth.checkPassword(String(req.body?.current || ''), c.password)) throw fail('Your current password is not correct.');
  const next = String(req.body?.next || '');
  if (next.length < 8) throw fail('Use a password of at least 8 characters.');
  c.password = auth.hashPassword(next);
  store.save();
  return {};
}));

router.delete('/me', wrap(req => {
  const c = req.customer;
  if (!auth.checkPassword(String(req.body?.password || ''), c.password)) throw fail('Your password is not correct.');
  // keep the bookings (accounting) but remove the personal details and the sign-in
  Object.assign(c, { closed: new Date().toISOString(), password: undefined, email: '', places: [], prefs: {}, name: 'Closed account', mobile: `closed-${c.id}` });
  data.log('customer', `App account ${c.id} closed`);
  store.save();
  return {};
}));

/* ---------- bookings ---------- */
const visible = (c, b) => c.verified !== false || !c.appSince || String(b.createdAt || '') >= c.appSince;
let lastPull = 0;
async function pullWebsite() {
  if (!app.website.url || !app.website.token || Date.now() - lastPull < 4000) return;
  lastPull = Date.now();
  try { await require('./sync').pull(); } catch { /* website offline — show what we have */ }
}

function bookingOut(b) {
  const db = store.get();
  const d = b.driverId && db.drivers.find(x => x.id === b.driverId);
  const car = d && db.cars.find(x => x.id === d.carId);
  const cls = db.pricing.transfer.find(x => x.id === b.classId);
  const hoursLeft = (new Date(b.pickupAt) - Date.now()) / 3600e3;
  const live = ['awaiting', 'assigned', 'confirmed', 'on_way'].includes(b.status);
  return {
    ref: b.ref, service: b.service, label: b.label, status: b.status, step: b.tripStep || null,
    pickup: b.pickup, dropoff: b.dropoff, pickupAt: b.pickupAt, flight: b.flight || '', hours: b.hours || null, days: b.days || null,
    classId: b.classId || '', className: cls ? (cls.name.en || cls.name) : '', vehicle: b.vehicle || '',
    amount: b.status === 'cancelled' ? (b.noShow ? b.amount : 0) : b.amount || 0, refund: b.refund || 0, payStatus: b.payStatus || 'pending',
    chauffeur: d ? { name: d.name.split(' ')[0], rating: d.rating, phone: ['assigned', 'on_way'].includes(b.status) ? d.phone : '' } : null,
    car: car ? { model: car.model, plate: car.plate } : null,
    noShow: !!b.noShow, rating: b.rating || null,
    upcoming: live,
    canCancel: ['awaiting', 'assigned', 'confirmed'].includes(b.status) && hoursLeft > 24,
    canRate: b.status === 'completed' && !b.rating && !!b.driverId,
    canPay: live && b.payStatus === 'pending' && b.source === 'website'
  };
}

router.get('/bookings', wrap(async req => {
  await pullWebsite();
  const c = req.customer;
  const list = store.get().bookings.filter(b => b.customerId === c.id && visible(c, b)).map(bookingOut);
  return {
    upcoming: list.filter(b => b.upcoming).sort((a, b) => a.pickupAt.localeCompare(b.pickupAt)),
    past: list.filter(b => !b.upcoming).sort((a, b) => b.pickupAt.localeCompare(a.pickupAt)).slice(0, 100)
  };
}));

router.post('/bookings/:ref/cancel', wrap(req => {
  const b = store.get().bookings.find(x => x.ref === req.params.ref && x.customerId === req.customer.id && visible(req.customer, x));
  if (!b) throw fail('Booking not found.', 404);
  const out = bookingOut(b);
  if (!out.canCancel) throw fail(['completed', 'cancelled'].includes(b.status) ? 'This booking can no longer be cancelled.' : 'Less than 24 hours to pickup — please call the concierge to change or cancel.');
  data.setStatus(b.ref, 'cancelled');
  b.cancelledBy = 'customer';
  data.log('booking', `${b.ref} cancelled by the customer in the app`);
  store.save();
  return { booking: bookingOut(b) };
}));

router.post('/bookings/:ref/rate', wrap(req => {
  const db = store.get();
  const b = db.bookings.find(x => x.ref === req.params.ref && x.customerId === req.customer.id && visible(req.customer, x));
  if (!b) throw fail('Booking not found.', 404);
  if (b.status !== 'completed' || !b.driverId) throw fail('You can rate a trip after it is completed.');
  if (b.rating) throw fail('You already rated this trip.');
  const stars = Math.round(Number(req.body?.stars));
  if (!(stars >= 1 && stars <= 5)) throw fail('Choose 1 to 5 stars.');
  b.rating = { stars, comment: clean(req.body?.comment, 500), at: new Date().toISOString() };
  const d = db.drivers.find(x => x.id === b.driverId);
  if (d) {
    const rated = db.bookings.filter(x => x.driverId === d.id && x.rating?.stars);
    d.rating = r3(rated.reduce((t, x) => t + x.rating.stars, 0) / rated.length);
  }
  data.log('booking', `${b.ref} rated ${stars}★ by the customer`);
  store.save();
  return { booking: bookingOut(b) };
}));

module.exports = { router };
