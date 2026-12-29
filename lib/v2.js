/**
 * Dashboard v2 — features that match the Blacklane-style website:
 *  - City-to-city routes with fixed prices per class (website footer "City-to-city rides")
 *  - Promotion codes (Blacklane "Apply promotion" at checkout)
 *  - Business accounts (Blacklane for Business: monthly invoicing, bookers, credit limit)
 * Data lives in the same data/db.json; missing collections are created on first run.
 */
const store = require('./store');

const r3 = n => Math.round(n * 1000) / 1000;
const num = (v, min = 0) => { const x = Number(v); if (!Number.isFinite(x) || x < min) throw new Error('Please enter a valid number'); return r3(x); };
const txt = (v, max = 80) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
const id = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

function ensure() {
  const db = store.get();
  let changed = false;
  if (!db.routes) {
    const km = { Nizwa: 165, Sur: 205, Duqm: 550, Sohar: 230, 'Jebel Akhdar': 150, Salalah: 1020 };
    const per = Object.fromEntries((db.pricing?.transfer || []).map(c => [c.id, c.perKm]));
    db.routes = Object.entries(km).map(([to, k]) => ({
      id: id('r'), from: 'Muscat', to, km: k, hours: Math.round((k / 95) * 10) / 10, live: to !== 'Salalah',
      prices: { business: r3(Math.ceil(k * (per.business || 0.45))), first: r3(Math.ceil(k * (per.first || 0.7))), van: r3(Math.ceil(k * (per.van || 0.6))) }
    }));
    changed = true;
  }
  if (!db.promos) {
    db.promos = [
      { code: 'WELCOME10', kind: 'percent', value: 10, appliesTo: 'all', maxUses: 500, used: 37, expires: '2027-03-31', live: true, note: 'First ride' },
      { code: 'AIRPORT5', kind: 'fixed', value: 5, appliesTo: 'transfer', maxUses: 0, used: 112, expires: '', live: true, note: 'Airport transfers' },
      { code: 'NATIONALDAY', kind: 'percent', value: 18, appliesTo: 'all', maxUses: 1000, used: 1000, expires: '2026-11-30', live: false, note: 'National Day' }
    ];
    changed = true;
  }
  if (!db.accounts) {
    const corp = (db.customers || []).filter(c => c.type === 'corporate');
    db.accounts = corp.map((c, i) => ({
      id: id('a'), customerId: c.id, name: c.name, contact: c.mobile, email: '', billing: 'monthly', creditLimit: [5000, 2500, 1500][i % 3], discount: [10, 5, 0][i % 3],
      bookers: [{ name: (c.name.split(' ')[0] || 'Travel') + ' travel desk', mobile: c.mobile }], status: 'active', createdAt: c.createdAt
    }));
    changed = true;
  }
  if (changed) store.save();
  return db;
}

/* ---------- read models ---------- */
function routes() {
  const db = ensure();
  const trips = db.bookings.filter(b => b.label === 'city' && b.status !== 'cancelled');
  const list = db.routes.map(r => ({ ...r, trips: trips.filter(b => String(b.dropoff || '').toLowerCase().includes(r.to.toLowerCase())).length }));
  return { list, kpi: { routes: list.length, live: list.filter(r => r.live).length, trips: trips.length, revenue: r3(trips.reduce((t, b) => t + (b.amount || 0), 0)) } };
}

function promos() {
  const db = ensure();
  const today = new Date().toISOString().slice(0, 10);
  const list = db.promos.map(p => ({ ...p, expired: !!p.expires && p.expires < today, full: p.maxUses > 0 && p.used >= p.maxUses }))
    .map(p => ({ ...p, state: !p.live ? 'paused' : p.expired ? 'expired' : p.full ? 'full' : 'active' }));
  return { list, kpi: { total: list.length, active: list.filter(p => p.state === 'active').length, redeemed: list.reduce((t, p) => t + p.used, 0) } };
}

function accounts() {
  const db = ensure();
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const list = db.accounts.map(a => {
    const bks = db.bookings.filter(b => b.customerId === a.customerId && b.status !== 'cancelled');
    const month = bks.filter(b => new Date(b.pickupAt) >= monthStart);
    const unbilled = r3(month.filter(b => b.payStatus !== 'paid').reduce((t, b) => t + (b.amount || 0), 0));
    return { ...a, trips: bks.length, monthSpend: r3(month.reduce((t, b) => t + (b.amount || 0), 0)), unbilled, usage: a.creditLimit ? Math.min(100, Math.round((unbilled / a.creditLimit) * 100)) : 0 };
  });
  return { list, kpi: { accounts: list.length, active: list.filter(a => a.status === 'active').length, month: r3(list.reduce((t, a) => t + a.monthSpend, 0)), unbilled: r3(list.reduce((t, a) => t + a.unbilled, 0)) } };
}

/* ---------- mutations ---------- */
function saveRoute(b) {
  const db = ensure();
  const from = txt(b.from, 40) || 'Muscat', to = txt(b.to, 40);
  if (!to) throw new Error('Destination is required');
  const data = { from, to, km: Math.round(num(b.km, 1)), hours: num(b.hours || 0), live: b.live !== false, prices: { business: num(b.business), first: num(b.first), van: num(b.van) } };
  const ex = b.id && db.routes.find(r => r.id === b.id);
  if (ex) Object.assign(ex, data); else db.routes.push({ id: id('r'), ...data });
  store.save(); return { route: ex || db.routes[db.routes.length - 1] };
}
function toggleRoute(rid, live) { const r = ensure().routes.find(x => x.id === rid); if (!r) throw new Error('Route not found'); r.live = !!live; store.save(); return { route: r }; }

function savePromo(b) {
  const db = ensure();
  const code = txt(b.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 3) throw new Error('Code must be at least 3 letters or numbers');
  const kind = b.kind === 'fixed' ? 'fixed' : 'percent';
  const value = num(b.value, 0.001); if (kind === 'percent' && value > 100) throw new Error('Percent must be 100 or less');
  const data = { code, kind, value, appliesTo: ['all', 'transfer', 'hourly', 'city', 'rental', 'airport'].includes(b.appliesTo) ? b.appliesTo : 'all', maxUses: Math.round(num(b.maxUses || 0)), expires: /^\d{4}-\d{2}-\d{2}$/.test(b.expires || '') ? b.expires : '', note: txt(b.note, 60), live: b.live !== false };
  const ex = db.promos.find(p => p.code === code);
  if (ex) Object.assign(ex, data); else db.promos.unshift({ ...data, used: 0 });
  store.save(); return { promo: ex || db.promos[0] };
}
function togglePromo(code, live) { const p = ensure().promos.find(x => x.code === code); if (!p) throw new Error('Code not found'); p.live = !!live; store.save(); return { promo: p }; }

// Public check used by the website / apps at checkout: GET /api/public/promo/:code?service=transfer&amount=32
function checkPromo(code, service, amount) {
  const p = promos().list.find(x => x.code === String(code || '').toUpperCase());
  if (!p || p.state !== 'active') return { valid: false };
  if (p.appliesTo !== 'all' && p.appliesTo !== service) return { valid: false, reason: 'not_applicable' };
  const a = Number(amount) || 0;
  const discount = r3(p.kind === 'percent' ? (a * p.value) / 100 : Math.min(a, p.value));
  return { valid: true, code: p.code, kind: p.kind, value: p.value, discount };
}

function saveAccount(b) {
  const db = ensure();
  const name = txt(b.name, 80); if (!name) throw new Error('Company name is required');
  const contact = txt(b.contact, 20); if (!/^\+?[0-9 ]{8,16}$/.test(contact)) throw new Error('Please enter a valid mobile');
  let cust = db.customers.find(c => c.name.toLowerCase() === name.toLowerCase());
  if (!cust) { cust = { id: 'u' + Date.now().toString(36), name, mobile: contact, type: 'corporate', lang: 'en', pastBookings: 0, pastSpent: 0, createdAt: new Date().toISOString() }; db.customers.push(cust); }
  cust.type = 'corporate';
  const acc = { id: id('a'), customerId: cust.id, name, contact, email: txt(b.email, 120), billing: b.billing === 'per_trip' ? 'per_trip' : 'monthly', creditLimit: num(b.creditLimit || 0), discount: num(b.discount || 0), bookers: txt(b.booker) ? [{ name: txt(b.booker), mobile: contact }] : [], status: 'active', createdAt: new Date().toISOString() };
  db.accounts.unshift(acc); store.save(); return { account: acc };
}
function setAccountStatus(aid, status) { const a = ensure().accounts.find(x => x.id === aid); if (!a) throw new Error('Account not found'); a.status = status === 'paused' ? 'paused' : 'active'; store.save(); return { account: a }; }

module.exports = { ensure, routes, promos, accounts, saveRoute, toggleRoute, savePromo, togglePromo, checkPromo, saveAccount, setAccountStatus };
