/**
 * The Billion — Control dashboard (Node.js + Express + EJS)
 * Control dashboard v2 (matches the Blacklane-style website v2)
 * Run:  npm install && npm start   →  http://localhost:4001
 */
const path = require('path');
const fs = require('fs');
// .env next to this file (Node 20.12+ built-in). Real environment variables win.
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* no .env — use the environment */ }
const express = require('express');
const compression = require('compression');
const helmet = require('helmet');

const appCfg = require('./config/app');
const store = require('./lib/store');
const data = require('./lib/data');
const auth = require('./lib/auth');
const sync = require('./lib/sync');
const { icon } = require('./lib/icons');
const locales = { en: require('./locales/en'), ar: require('./locales/ar') };
const v2 = require('./lib/v2');
const driverApi = require('./lib/driverApi');
const riderApi = require('./lib/riderApi');
const media = require('./lib/media');
const fleetx = require('./lib/fleetx');
locales.en.v2 = require('./locales/v2.en');
locales.ar.v2 = require('./locales/v2.ar');
Object.assign(locales.en.nav, locales.en.v2.nav);
Object.assign(locales.ar.nav, locales.ar.v2.nav);

const app = express();
const PORT = process.env.PORT || 4001; // v2 runs beside the original dashboard (4000)
const isProd = process.env.NODE_ENV === 'production';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');
// Google Maps (Dispatch page) needs its own hosts in the content security policy, only when a key is set
const G = appCfg.googleMapsKey ? {
  script: ['https://maps.googleapis.com', 'https://maps.gstatic.com', "'unsafe-eval'"],
  style: ["'unsafe-inline'", 'https://fonts.googleapis.com'],
  img: ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com', 'blob:'],
  connect: ['https://*.googleapis.com', 'https://*.google.com', 'https://*.gstatic.com'],
  font: ['https://fonts.gstatic.com']
} : { script: [], style: [], img: [], connect: [], font: [] };
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'", ...G.script], styleSrc: ["'self'", ...G.style], styleSrcAttr: ["'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', ...G.img], fontSrc: ["'self'", ...G.font], connectSrc: ["'self'", ...G.connect], workerSrc: ["'self'", 'blob:'],
      formAction: ["'self'"], frameAncestors: ["'none'"]
    }
  }
}));
app.use(compression());
app.use(express.static(path.join(__dirname, 'public'), { maxAge: isProd ? '7d' : 0 }));
// car photos arrive as resized data URLs, so only /api/cars accepts larger bodies
const jsonSmall = express.json({ limit: '50kb' }), jsonPhoto = express.json({ limit: '8mb' });
app.use((req, res, next) => (/^\/api\/(cars(\/|$)|driver\/documents\/)/.test(req.path) ? jsonPhoto : jsonSmall)(req, res, next));
app.use('/media', media.router);
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

/* ---------- i18n + helpers ---------- */
function helpers(lang) {
  const dict = locales[lang];
  const look = (o, k) => k.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
  const t = (key, vars = {}) => {
    let v = look(dict, key); if (v === undefined) v = look(locales.en, key); if (v === undefined) return key;
    return typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : v;
  };
  const loc = lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB';
  const fmt = (iso, opts) => new Intl.DateTimeFormat(loc, { timeZone: appCfg.timezone, ...opts }).format(new Date(iso));
  const num = (n, d = 3) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return {
    lang, dir: lang === 'ar' ? 'rtl' : 'ltr', t, icon, cfg: appCfg,
    L: o => (o && typeof o === 'object' ? o[lang] ?? o.en : o),
    num, omr: n => num(n, 3), omr0: n => num(n, 0),
    time: iso => fmt(iso, { hour: '2-digit', minute: '2-digit', hour12: false }),
    day: iso => {
      const k = data.dayKey(iso), today = data.todayKey();
      if (k === today) return t('app.today');
      if (k === data.addDays(today, 1)) return lang === 'ar' ? 'غداً' : 'Tomorrow';
      if (k === data.addDays(today, -1)) return lang === 'ar' ? 'أمس' : 'Yesterday';
      return fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' });
    },
    date: iso => fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' }),
    shortName: n => { const p = String(n || '').split(' '); return p.length > 1 && !/\.$/.test(p[0]) ? `${p[0]} ${p[p.length - 1][0]}.` : n; },
    initials: n => String(n || '').split(' ').filter(w => !/^(Al|A\.)$/i.test(w)).map(w => w[0]).slice(0, 2).join('').toUpperCase(),
    serviceLabel: b => t('service.' + b.label),
    pill: (kind, value) => `<span class="pill pill--${value}"><i></i>${t(kind + '.' + value)}</span>`,
    todayLabel: fmt(new Date().toISOString(), { weekday: 'short', day: 'numeric', month: 'short' })
  };
}

/* ---------- auth ---------- */
const COOKIE = 'tb_session';
const cookieOpts = maxAgeSec => `Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${isProd ? '; Secure' : ''}`;
app.use((req, res, next) => {
  const c = auth.parseCookies(req);
  req.lang = c.tb_lang === 'ar' ? 'ar' : 'en';
  const uid = auth.readToken(c[COOKIE]);
  req.user = uid ? store.get().users.find(u => u.id === uid) : null;
  next();
});

app.get('/lang/:l', (req, res) => {
  const l = req.params.l === 'ar' ? 'ar' : 'en';
  res.setHeader('Set-Cookie', `tb_lang=${l}; Path=/; SameSite=Lax; Max-Age=31536000`);
  const back = req.get('referer');
  res.redirect(back && new URL(back).host === req.get('host') ? back : '/');
});

const attempts = new Map();
app.get('/login', (req, res) => res.render('pages/login', { ...helpers(req.lang), error: false, email: '' }));
app.post('/login', (req, res) => {
  const key = req.ip, now = Date.now();
  const list = (attempts.get(key) || []).filter(x => now - x < 15 * 60e3);
  if (list.length >= 8) return res.status(429).render('pages/login', { ...helpers(req.lang), error: true, email: '' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = store.get().users.find(u => u.email === email);
  if (!user || !auth.checkPassword(String(req.body.password || ''), user.password)) {
    list.push(now); attempts.set(key, list);
    return res.status(401).render('pages/login', { ...helpers(req.lang), error: true, email });
  }
  attempts.delete(key);
  res.setHeader('Set-Cookie', `${COOKIE}=${auth.makeToken(user.id)}; ${cookieOpts(appCfg.sessionHours * 3600)}`);
  res.redirect('/');
});
app.post('/logout', (req, res) => { res.setHeader('Set-Cookie', `${COOKIE}=; ${cookieOpts(0)}`); res.redirect('/login'); });

// Public price list for the website and the apps
app.get('/api/public/pricing', (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  const p = store.get().pricing;
  res.json({ currency: appCfg.currency, transfer: p.transfer, rental: p.rental, airport: p.airport.filter(s => s.live) });
});

// Public: city-to-city routes and promo check for the website v2 and the apps
app.get('/api/public/routes', (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.json({ currency: appCfg.currency, routes: v2.routes().list.filter(r => r.live).map(({ trips, ...r }) => r) });
});
app.get('/api/public/promo/:code', (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.json(v2.checkPromo(req.params.code, String(req.query.service || ''), req.query.amount));
});

// Driver app API (its own sign-in with mobile + PIN) and public trip tracking for the rider app
app.use('/api/driver', driverApi.router);
app.use('/api/rider', riderApi.router);
app.get('/api/public/track/:ref', driverApi.publicTrack);

// Everything below needs a signed-in user
app.use((req, res, next) => {
  if (req.user) return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/partials/')) return res.status(401).json({ ok: false, error: 'Signed out' });
  res.redirect('/login');
});
// API calls must be JSON from our own pages (blocks cross-site form posts)
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ ok: false });
  next();
});

/* ---------- pages ---------- */
function page(view, nav, build) {
  return (req, res) => {
    const h = helpers(req.lang);
    const db = store.get();
    const awaiting = db.bookings.filter(b => b.status === 'awaiting' && data.needsDriver(b) && new Date(b.pickupAt) > Date.now() - 2 * 3600e3).length;
    res.render('pages/' + view, { ...h, nav, user: req.user, badges: { dispatch: awaiting, messages: (db.messages || []).filter(m => !m.done).length }, query: req.query, pricing: db.pricing, ...build(req, h) });
  };
}
app.get('/', page('overview', 'overview', () => ({ o: data.overview() })));
app.get('/bookings', page('bookings', 'bookings', req => {
  const tab = data.TABS[req.query.tab] ? req.query.tab : 'all';
  return { tab, list: data.bookings({ tab, q: String(req.query.q || '') }), counts: data.tabCounts() };
}));
app.get('/dispatch', page('dispatch', 'dispatch', () => ({ d: data.dispatch() })));
app.get('/fleet', page('fleet', 'fleet', () => ({ f: data.fleet() })));
app.get('/drivers', page('drivers', 'drivers', () => ({ d: data.drivers(), cars: store.get().cars })));
app.get('/customers', page('customers', 'customers', req => ({ c: data.customers(String(req.query.q || '')) })));
app.get('/pricing', page('pricing', 'pricing', () => ({})));
app.get('/payments', page('payments', 'payments', () => ({ p: data.payments() })));
app.get('/routes', page('routes', 'routes', () => ({ r: v2.routes() })));
app.get('/messages', page('messages', 'messages', () => ({ m: fleetx.messages() })));
app.get('/settings', page('settings', 'settings', () => ({})));
app.get('/promos', page('promos', 'promos', () => ({ p: v2.promos() })));
app.get('/accounts', page('accounts', 'accounts', () => ({ a: v2.accounts() })));

// Booking drawer (HTML fragment)
app.get('/partials/booking/:ref', (req, res) => {
  const b = store.get().bookings.find(x => x.ref === req.params.ref);
  if (!b) return res.status(404).send('');
  const h = helpers(req.lang);
  const eb = data.enrich(b);
  res.render('partials/booking-drawer', { ...h, b: eb, drivers: data.dispatch().drivers, car: eb.driver ? store.get().cars.find(c => c.id === eb.driver.carId) : null });
});

/* ---------- API ---------- */
const ok = (res, body = {}) => res.json({ ok: true, ...body });
const fail = (res, e) => res.status(400).json({ ok: false, error: e.message || String(e) });
const wrap = fn => (req, res) => { try { ok(res, fn(req) || {}); } catch (e) { fail(res, e); } };

app.patch('/api/bookings/:ref', wrap(req => ({ booking: data.setStatus(req.params.ref, req.body.status) })));
app.post('/api/bookings', wrap(req => ({ booking: data.createBooking(req.body || {}) })));
app.post('/api/assign', wrap(req => ({ booking: data.assign(req.body.ref, req.body.driverId) })));
app.post('/api/auto-assign', wrap(() => ({ assigned: data.autoAssign() })));

app.post('/api/cars', wrap(req => fleetx.addCar(req.body || {})));
app.patch('/api/cars/:id', wrap(req => fleetx.editCar(req.params.id, req.body || {})));
app.post('/api/drivers', wrap(req => fleetx.addDriver(req.body || {})));
app.patch('/api/drivers/:id', wrap(req => fleetx.editDriver(req.params.id, req.body || {})));
// Passenger app: staff confirmed who owns the mobile → older bookings of that number show in the app
app.post('/api/customers/:id/verify', wrap(req => {
  const c = store.get().customers.find(x => x.id === req.params.id && !x.closed);
  if (!c) throw new Error('Customer not found');
  c.verified = true;
  data.log('customer', `${c.name}: app account confirmed by ${req.user.email}`);
  store.save();
  return {};
}));
// Passenger app: temporary password after a "forgot password" request (staff confirm the caller first)
app.post('/api/customers/:id/password', wrap(req => {
  const c = store.get().customers.find(x => x.id === req.params.id && !x.closed);
  if (!c) throw new Error('Customer not found');
  const pw = String(req.body?.password || '');
  if (pw.length < 8) throw new Error('Use at least 8 characters');
  c.password = auth.hashPassword(pw);
  c.verified = true; // staff confirmed the caller
  data.log('customer', `${c.name}: temporary app password set by ${req.user.email}`);
  store.save();
  return {};
}));
// Driver documents uploaded from the driver app: view (staff only) and approve / reject
app.get('/driver-docs/:file', (req, res) => {
  const f = String(req.params.file);
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/i.test(f)) return res.status(404).end();
  const p = path.join(require('./lib/driverExtra').DOC_DIR, f);
  if (!require('fs').existsSync(p)) return res.status(404).end();
  res.set('Cache-Control', 'private, no-store');
  res.sendFile(p);
});
app.post('/api/drivers/:id/documents/:type', wrap(req => {
  const d = store.get().drivers.find(x => x.id === req.params.id);
  const doc = d && d.documents && d.documents[req.params.type];
  if (!doc) throw new Error('Document not found');
  const status = req.body?.status === 'valid' ? 'valid' : 'rejected';
  doc.status = status; doc.reviewedAt = new Date().toISOString();
  if (status === 'valid' && doc.expiry) {
    if (req.params.type === 'licence') d.licenceExpiry = doc.expiry;
    if (req.params.type === 'permit') d.permitExpiry = doc.expiry;
  }
  data.log('driver', `${d.name}: ${req.params.type} ${status === 'valid' ? 'approved' : 'rejected'}`);
  store.save();
  return {};
}));
app.patch('/api/messages/:id', wrap(req => fleetx.setMessageDone(req.params.id, req.body?.done)));
app.post('/api/settings/password', wrap(req => fleetx.changePassword(req.user, req.body || {})));
app.put('/api/pricing', wrap(req => {
  const db = store.get(), p = req.body || {};
  const n = (v, min = 0) => { const x = Number(v); if (!Number.isFinite(x) || x < min) throw new Error('Prices must be positive numbers'); return Math.round(x * 1000) / 1000; };
  (p.transfer || []).forEach(x => { const c = db.pricing.transfer.find(y => y.id === x.id); if (c) Object.assign(c, { airport: n(x.airport), hourly: n(x.hourly), perKm: n(x.perKm), freeWait: Math.round(n(x.freeWait)) }); });
  (p.rental || []).forEach(x => { const c = db.pricing.rental.find(y => y.id === x.id); if (c) Object.assign(c, { perDay: n(x.perDay), week: n(x.week), deposit: n(x.deposit) }); });
  (p.airport || []).forEach(x => { const c = db.pricing.airport.find(y => y.id === x.id); if (c) Object.assign(c, { price: n(x.price), live: !!x.live }); });
  data.log('pricing', 'Prices updated'); store.save(); return { pricing: db.pricing };
}));
app.post('/api/payouts', wrap(() => {
  const db = store.get(), p = data.payments();
  if (!p.kpi.dueDrivers) throw new Error('Nothing is due');
  db.payouts.unshift({ at: new Date().toISOString(), amount: p.kpi.dueDrivers, trips: p.kpi.owedCount });
  db.meta.lastDriverPayout = new Date().toISOString();
  data.log('payout', `Drivers paid ${p.kpi.dueDrivers}`); store.save(); return { amount: p.kpi.dueDrivers };
}));
app.post('/api/routes', wrap(req => v2.saveRoute(req.body || {})));
app.patch('/api/routes/:id', wrap(req => v2.toggleRoute(req.params.id, req.body.live)));
app.post('/api/promos', wrap(req => v2.savePromo(req.body || {})));
app.patch('/api/promos/:code', wrap(req => v2.togglePromo(req.params.code, req.body.live)));
app.post('/api/accounts', wrap(req => v2.saveAccount(req.body || {})));
app.patch('/api/accounts/:id', wrap(req => v2.setAccountStatus(req.params.id, req.body.live ? 'active' : 'paused')));
app.get('/api/search', (req, res) => ok(res, { results: data.search(req.query.q) }));
app.get('/api/live', (req, res) => {
  const db = store.get();
  const since = String(req.query.since || '');
  ok(res, {
    now: new Date().toISOString(),
    fresh: db.bookings.filter(b => b.source === 'website' && since && b.createdAt > since).map(b => b.ref),
    awaiting: db.bookings.filter(b => b.status === 'awaiting' && data.needsDriver(b) && new Date(b.pickupAt) > Date.now() - 2 * 3600e3).length
  });
});

app.get('/export/payments.csv', (req, res) => {
  const h = helpers(req.lang);
  const rows = data.payments().tx.map(b => [b.ref, b.customer?.name, h.serviceLabel(b), h.t('method.' + b.method) + (b.card ? ` ${b.card}` : ''), data.dayKey(b.pickupAt), h.t('pay.' + b.payStatus), (b.amount || b.refund || 0).toFixed(3)]);
  const csv = [['Booking', 'Customer', 'Service', 'Method', 'Date', 'Payment', 'Amount (OMR)'], ...rows]
    .map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="thebillion-payments-${data.todayKey()}.csv"`);
  res.send('﻿' + csv);
});

app.use((req, res) => res.status(404).render('pages/404', { ...helpers(req.lang), nav: null, user: req.user, badges: {}, query: {}, pricing: store.get().pricing }));

store.load();
v2.ensure();
fleetx.ensure();
sync.start();
app.listen(PORT, () => console.log(`The Billion dashboard running on http://localhost:${PORT}`));
