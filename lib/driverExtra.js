/**
 * Driver app API — part 2 (needs a driver token; added to the /api/driver router by driverApi.js).
 *
 *   GET   /api/driver/jobs/:ref                     → one job with times, waiting, rating (trip detail)
 *   POST  /api/driver/jobs/:ref/noshow              → passenger did not come (after the free waiting time)
 *   GET   /api/driver/history?month=YYYY-MM          → finished trips of a month + totals
 *   GET   /api/driver/ratings                       → average, count, stars 1-5, recent comments
 *   GET   /api/driver/payouts                       → weekly statements (last 10 weeks)
 *   GET   /api/driver/documents                     → licence, ID, permit, insurance, registration
 *   POST  /api/driver/documents/:type { image, expiry }   → upload a photo (reviewed in the dashboard)
 *   POST  /api/driver/pin { current, next }         → change PIN
 *   POST  /api/driver/sos { lat, lng, note }        → emergency alert to operations (Messages + activity)
 *   GET   /api/driver/support                       → operations phone / WhatsApp
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const data = require('./data');
const auth = require('./auth');
const app = require('../config/app');

const r3 = n => Math.round(n * 1000) / 1000;
const DOC_DIR = path.join(__dirname, '..', 'data', 'uploads', 'docs');
const DOC_TYPES = ['licence', 'id', 'permit', 'insurance', 'registration'];
const IMG = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Free waiting in minutes: airport pickups 60, everything else 15. */
const freeWait = b => (b.label === 'airport' || b.flight || b.service === 'airport' ? 60 : 15);
const isDone = b => b.status === 'completed' || b.noShow;

function waitInfo(b) {
  const t = b.tripTimes || {};
  const arrived = t.arrived && new Date(t.arrived), boarded = t.on_board && new Date(t.on_board);
  const waited = arrived ? Math.max(0, Math.round(((boarded || (b.noShow ? new Date(t.no_show || Date.now()) : new Date())) - arrived) / 60000)) : 0;
  return { freeWait: freeWait(b), waited, extraWait: Math.max(0, waited - freeWait(b)) };
}

function earnOf(b) { return r3((b.noShow ? (b.noShowAmount || 0) : (b.amount || 0)) * app.driverShare); }

function detail(b, jobFn, driver) {
  const base = jobFn(b, driver);
  const t = b.tripTimes || {};
  const start = t.on_board && new Date(t.on_board), end = t.completed && new Date(t.completed);
  return {
    ...base, ...waitInfo(b), earn: earnOf(b), noShow: !!b.noShow,
    durationMin: start && end ? Math.max(0, Math.round((end - start) / 60000)) : null,
    rating: b.rating || null
  };
}

function weekStart(key) { // Monday of the week, YYYY-MM-DD
  const d = new Date(key + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7;
  return data.addDays(key, -dow);
}

module.exports = function addDriverRoutes(router, wrap, jobFn) {
  router.get('/support', wrap(() => ({ phone: app.opsPhone, whatsapp: app.opsWhatsapp, emergency: '9999' })));

  router.get('/history', wrap(req => {
    const db = store.get(), d = req.driver;
    const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? req.query.month : data.todayKey().slice(0, 7);
    const list = db.bookings.filter(b => b.driverId === d.id && isDone(b) && data.dayKey(b.pickupAt).slice(0, 7) === month)
      .sort((a, b) => b.pickupAt.localeCompare(a.pickupAt));
    const months = [...new Set(db.bookings.filter(b => b.driverId === d.id && isDone(b)).map(b => data.dayKey(b.pickupAt).slice(0, 7)))].sort().reverse();
    return {
      month, months: months.length ? months : [month],
      total: r3(list.reduce((t, b) => t + earnOf(b), 0)), count: list.length,
      trips: list.map(b => ({ ref: b.ref, at: b.pickupAt, pickup: b.pickup, dropoff: b.dropoff, label: b.label, service: b.service,
        earn: earnOf(b), noShow: !!b.noShow, stars: b.rating?.stars || null }))
    };
  }));

  router.get('/ratings', wrap(req => {
    const db = store.get(), d = req.driver;
    const rated = db.bookings.filter(b => b.driverId === d.id && b.rating?.stars).sort((a, b) => b.pickupAt.localeCompare(a.pickupAt));
    const stars = [5, 4, 3, 2, 1].map(s => ({ stars: s, count: rated.filter(b => b.rating.stars === s).length }));
    const avg = rated.length ? rated.reduce((t, b) => t + b.rating.stars, 0) / rated.length : (d.rating || 5);
    return {
      average: Math.round(avg * 100) / 100, count: rated.length, stars,
      comments: rated.filter(b => b.rating.comment).slice(0, 20).map(b => ({ ref: b.ref, at: b.pickupAt, stars: b.rating.stars, comment: b.rating.comment }))
    };
  }));

  router.get('/payouts', wrap(req => {
    const db = store.get(), d = req.driver;
    const today = data.todayKey(), paidUntil = db.meta.lastDriverPayout || '1970-01-01';
    const done = db.bookings.filter(b => b.driverId === d.id && isDone(b));
    const thisWeek = weekStart(today);
    const weeks = Array.from({ length: 10 }, (_, i) => data.addDays(thisWeek, -7 * i)).map(start => {
      const end = data.addDays(start, 6);
      const list = done.filter(b => { const k = data.dayKey(b.pickupAt); return k >= start && k <= end; });
      const gross = r3(list.reduce((t, b) => t + (b.noShow ? (b.noShowAmount || 0) : (b.amount || 0)), 0));
      return {
        start, end, trips: list.length, gross, share: app.driverShare, earn: r3(gross * app.driverShare),
        status: start === thisWeek ? 'open' : end <= paidUntil.slice(0, 10) ? 'paid' : 'pending'
      };
    });
    return { weeks, lastPayout: db.meta.lastDriverPayout || null };
  }));

  router.get('/documents', wrap(req => {
    const d = req.driver;
    const docs = d.documents || {};
    return {
      documents: DOC_TYPES.map(type => {
        const x = docs[type] || {};
        const expiry = x.expiry || null;
        const days = expiry ? Math.round((new Date(expiry) - Date.now()) / 86400e3) : null;
        const status = x.status === 'pending' ? 'pending' : !x.file && !expiry ? 'missing' : days !== null && days < 0 ? 'expired' : days !== null && days <= 30 ? 'expiring' : 'valid';
        return { type, status, expiry, days, uploadedAt: x.uploadedAt || null, hasFile: !!x.file };
      })
    };
  }));

  router.post('/documents/:type', wrap(req => {
    const d = req.driver, type = req.params.type;
    if (!DOC_TYPES.includes(type)) throw new Error('Unknown document');
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || ''));
    if (!m) throw new Error('Please choose a photo');
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > 6 * 1024 * 1024) throw new Error('The photo must be under 6 MB');
    const expiry = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.expiry || '')) ? req.body.expiry : null;
    fs.mkdirSync(DOC_DIR, { recursive: true });
    const file = `${d.id}-${type}-${crypto.randomBytes(5).toString('hex')}.${IMG[m[1]]}`;
    fs.writeFileSync(path.join(DOC_DIR, file), buf);
    d.documents = d.documents || {};
    const old = d.documents[type]?.file;
    if (old) fs.promises.unlink(path.join(DOC_DIR, old)).catch(() => {});
    d.documents[type] = { file, expiry, status: 'pending', uploadedAt: new Date().toISOString() };
    const db = store.get();
    db.messages = db.messages || [];
    db.messages.push({ id: 'drv-' + crypto.randomBytes(5).toString('hex'), name: d.name, mobile: d.phone, email: '', interests: ['Driver document'],
      message: `${d.name} uploaded a new ${type}${expiry ? ` (expires ${expiry})` : ''}. Review it on the Drivers page.`, createdAt: new Date().toISOString(), done: false, source: 'driver' });
    data.log('driver', `${d.name}: uploaded ${type}`);
    store.save();
    return {};
  }));

  router.post('/pin', wrap(req => {
    const d = req.driver;
    const current = String(req.body?.current || ''), next = String(req.body?.next || '');
    const digits = s => String(s || '').replace(/\D/g, '');
    const good = d.pin ? auth.checkPassword(current, d.pin) : current === digits(d.phone).slice(-4);
    if (!good) throw new Error('Your current PIN is not correct');
    if (!/^\d{4,6}$/.test(next)) throw new Error('Use 4 to 6 digits');
    if (next === digits(d.phone).slice(-4)) throw new Error('Choose a PIN that is not the end of your mobile number');
    d.pin = auth.hashPassword(next);
    data.log('driver', `${d.name}: changed PIN`);
    store.save();
    return {};
  }));

  router.post('/sos', wrap(req => {
    const d = req.driver, db = store.get();
    const lat = Number(req.body?.lat), lng = Number(req.body?.lng);
    const where = Number.isFinite(lat) && Number.isFinite(lng) ? ` Location: https://maps.google.com/?q=${lat},${lng}` : '';
    const trip = db.bookings.find(b => b.driverId === d.id && b.status === 'on_way');
    db.messages = db.messages || [];
    db.messages.push({ id: 'sos-' + crypto.randomBytes(5).toString('hex'), name: `SOS · ${d.name}`, mobile: d.phone, email: '', interests: ['SOS'],
      message: `Emergency alert from ${d.name}${trip ? ` during ${trip.ref}` : ''}.${where}${req.body?.note ? ' Note: ' + String(req.body.note).slice(0, 300) : ''}`,
      createdAt: new Date().toISOString(), done: false, source: 'driver' });
    data.log('driver', `SOS from ${d.name}${trip ? ` (${trip.ref})` : ''}`);
    store.save();
    return {};
  }));

  router.post('/jobs/:ref/noshow', wrap(req => {
    const d = req.driver;
    const b = store.get().bookings.find(x => x.ref === req.params.ref && x.driverId === d.id);
    if (!b) throw new Error('Booking not found');
    if (b.tripStep !== 'arrived') throw new Error('Mark "I have arrived" first');
    const w = waitInfo(b);
    if (w.waited < w.freeWait) throw new Error(`You can mark a no-show after ${w.freeWait} minutes of waiting`);
    b.noShow = true;
    b.noShowAmount = b.amount || 0; // the passenger pays the full fare on a no-show
    b.tripStep = 'no_show';
    b.tripTimes = { ...(b.tripTimes || {}), no_show: new Date().toISOString() };
    data.setStatus(b.ref, 'cancelled');
    b.cancelReason = 'no_show';
    if (b.payStatus === 'refunded') b.payStatus = 'paid';
    b.amount = b.noShowAmount; b.refund = 0;
    data.log('trip', `${b.ref}: passenger no-show (${d.name})`);
    store.save();
    return { job: detail(b, jobFn, d) };
  }));

  // last: /jobs/:ref (GET) — one job in full
  router.get('/jobs/:ref', wrap(req => {
    const d = req.driver;
    const b = store.get().bookings.find(x => x.ref === req.params.ref && x.driverId === d.id);
    if (!b) throw new Error('Booking not found');
    return { job: detail(b, jobFn, d) };
  }));

  return { waitInfo, earnOf };
};

module.exports.DOC_DIR = DOC_DIR;
