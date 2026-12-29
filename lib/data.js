/** Read models and business rules used by the pages and the API. */
const store = require('./store');
const app = require('../config/app');

const TZ = app.timezone;
const dayKey = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d)); // YYYY-MM-DD
const todayKey = () => dayKey(Date.now());
const addDays = (key, n) => { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const r3 = n => Math.round(n * 1000) / 1000;
const sum = (arr, f) => r3(arr.reduce((t, x) => t + (f(x) || 0), 0));
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);

const STATUS = ['awaiting', 'assigned', 'confirmed', 'on_way', 'completed', 'cancelled'];
const TABS = {
  all: () => true,
  upcoming: b => ['awaiting', 'assigned', 'confirmed'].includes(b.status),
  in_progress: b => b.status === 'on_way',
  completed: b => b.status === 'completed',
  cancelled: b => b.status === 'cancelled'
};

const needsDriver = b => b.service !== 'rental' && (b.service !== 'airport' || !!b.classId);

function enrich(b) {
  const db = store.get();
  const customer = db.customers.find(c => c.id === b.customerId);
  const driver = b.driverId ? db.drivers.find(d => d.id === b.driverId) : null;
  return { ...b, customer, driver, needsDriver: needsDriver(b), isToday: dayKey(b.pickupAt) === todayKey() };
}

function bookings({ tab = 'all', q = '', day = null } = {}) {
  const t = todayKey();
  const ql = q.trim().toLowerCase();
  return store.get().bookings
    .filter(TABS[tab] || TABS.all)
    .filter(b => !day || dayKey(b.pickupAt) === day)
    .map(enrich)
    .filter(b => !ql || [b.ref, b.customer?.name, b.customer?.mobile, b.driver?.name, b.pickup, b.dropoff, b.flight].join(' ').toLowerCase().includes(ql))
    .sort((a, b) => {
      // today and upcoming first (by time), then history (newest first)
      const aKey = dayKey(a.pickupAt) >= t, bKey = dayKey(b.pickupAt) >= t;
      if (aKey !== bKey) return aKey ? -1 : 1;
      const done = x => ['completed', 'cancelled'].includes(x.status);
      if (aKey && done(a) !== done(b)) return done(a) ? 1 : -1;
      return aKey ? a.pickupAt.localeCompare(b.pickupAt) : b.pickupAt.localeCompare(a.pickupAt);
    });
}

function tabCounts() {
  const all = store.get().bookings;
  return Object.fromEntries(Object.entries(TABS).map(([k, f]) => [k, all.filter(f).length]));
}

function overview() {
  const db = store.get();
  const t = todayKey(), y = addDays(t, -1);
  const on = (k, b) => dayKey(b.pickupAt) === k;
  const live = b => b.status !== 'cancelled';
  const today = db.bookings.filter(b => on(t, b)), yest = db.bookings.filter(b => on(y, b));
  const revToday = sum(today.filter(live), b => b.amount), revYest = sum(yest.filter(live), b => b.amount);

  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)).map(k => ({
    key: k, total: sum(db.bookings.filter(b => on(k, b) && live(b)), b => b.amount), count: db.bookings.filter(b => on(k, b) && live(b)).length
  }));
  const fleet = ['in_use', 'available', 'maintenance'].map(s => ({ status: s, count: db.cars.filter(c => c.status === s).length }));

  const soon = Date.now() + 3 * 3600e3;
  const attention = [
    ...db.bookings.filter(b => b.status === 'awaiting' && needsDriver(b) && new Date(b.pickupAt) < soon && new Date(b.pickupAt) > Date.now() - 3600e3)
      .map(b => ({ kind: 'awaiting', ref: b.ref, at: b.pickupAt })),
    ...db.drivers.filter(d => d.docs === 'expiring').map(d => ({ kind: 'docs', id: d.id, name: d.name, note: d.docNote })),
    ...db.cars.filter(c => c.status === 'maintenance' || c.km >= c.serviceDueKm - 500).map(c => ({ kind: 'service', id: c.id, name: c.model, plate: c.plate })),
    ...db.bookings.filter(b => b.payStatus === 'pending' && b.status !== 'cancelled').map(b => ({ kind: 'payment', ref: b.ref, amount: b.amount }))
  ];

  return {
    kpi: {
      bookingsToday: today.length, bookingsDelta: pct(today.length, yest.length),
      carsOnRoad: db.cars.filter(c => c.status === 'in_use').length, carsTotal: db.cars.length,
      driversOnline: db.drivers.filter(d => d.status !== 'off').length, driversTotal: db.drivers.length,
      revenueToday: revToday, revenueDelta: pct(revToday, revYest)
    },
    days, fleet, attention,
    live: bookings({ day: t }).slice(0, 10)
  };
}

function dispatch() {
  const db = store.get();
  const waiting = bookings({ tab: 'upcoming' }).filter(b => b.status === 'awaiting' && b.needsDriver && new Date(b.pickupAt) > Date.now() - 2 * 3600e3);
  const drivers = db.drivers.filter(d => d.status === 'available').map(d => ({ ...d, car: db.cars.find(c => c.id === d.carId) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
  return { waiting, drivers };
}

function fleet() {
  const db = store.get();
  const cars = db.cars.map(c => ({ ...c, driver: db.drivers.find(d => d.carId === c.id && d.status === 'on_trip') || null }));
  const count = s => cars.filter(c => c.status === s).length;
  return { cars, kpi: { total: cars.length, available: count('available'), in_use: count('in_use'), maintenance: count('maintenance') } };
}

function drivers() {
  const db = store.get();
  const list = db.drivers.map(d => ({ ...d, pin: undefined, hasPin: !!d.pin, car: db.cars.find(c => c.id === d.carId) }));
  return {
    list,
    kpi: {
      total: list.length, onTrip: list.filter(d => d.status === 'on_trip').length,
      available: list.filter(d => d.status === 'available').length,
      rating: list.length ? (list.reduce((t, d) => t + d.rating, 0) / list.length).toFixed(1) : '—'
    }
  };
}

function customers(q = '') {
  const db = store.get();
  const month = todayKey().slice(0, 7);
  const ql = q.trim().toLowerCase();
  const list = db.customers.map(c => {
    const mine = db.bookings.filter(b => b.customerId === c.id).sort((a, b) => b.pickupAt.localeCompare(a.pickupAt));
    return { ...c, password: undefined, hasApp: !!c.password && !c.closed, bookings: c.pastBookings + mine.length, spent: r3(c.pastSpent + sum(mine, b => b.amount)), last: mine[0] || null };
  }).filter(c => !ql || (c.name + ' ' + c.mobile).toLowerCase().includes(ql))
    .sort((a, b) => (b.last?.pickupAt || '').localeCompare(a.last?.pickupAt || ''));
  return {
    list,
    kpi: {
      total: db.customers.length,
      newThisMonth: db.customers.filter(c => dayKey(c.createdAt).slice(0, 7) === month).length,
      repeat: db.customers.length ? Math.round((list.filter(c => c.bookings > 1).length / list.length) * 100) : 0,
      corporate: db.customers.filter(c => c.type === 'corporate').length
    }
  };
}

function payments() {
  const db = store.get();
  const month = todayKey().slice(0, 7);
  const inMonth = b => dayKey(b.pickupAt).slice(0, 7) === month;
  const since = db.meta.lastDriverPayout || '1970-01-01';
  const owed = db.bookings.filter(b => b.status === 'completed' && b.driverId && b.pickupAt > since);
  const tx = bookings().filter(b => new Date(b.pickupAt) <= Date.now() + 2 * 86400e3);
  return {
    tx,
    kpi: {
      collected: sum(db.bookings.filter(b => inMonth(b) && b.payStatus === 'paid'), b => b.amount),
      pending: sum(db.bookings.filter(b => ['pending', 'invoice'].includes(b.payStatus) && b.status !== 'cancelled'), b => b.amount),
      deposits: sum(db.bookings.filter(b => b.service === 'rental' && ['confirmed', 'on_way'].includes(b.status)),
        b => (db.pricing.rental.find(r => r.id === b.carId) || {}).deposit || 0),
      dueDrivers: r3(sum(owed, b => b.amount) * app.driverShare), owedCount: owed.length
    },
    lastPayout: db.meta.lastDriverPayout
  };
}

function search(q) {
  const ql = String(q || '').trim().toLowerCase();
  if (ql.length < 2) return [];
  const db = store.get();
  const hit = s => String(s || '').toLowerCase().includes(ql);
  return [
    ...db.bookings.map(enrich).filter(b => hit(b.ref) || hit(b.customer?.name) || hit(b.flight)).slice(0, 6).map(b => ({ type: 'booking', id: b.ref, title: b.ref, sub: `${b.customer?.name || ''} · ${b.pickup}` })),
    ...db.customers.filter(c => hit(c.name) || hit(c.mobile)).slice(0, 4).map(c => ({ type: 'customer', id: c.id, title: c.name, sub: c.mobile })),
    ...db.drivers.filter(d => hit(d.name)).slice(0, 4).map(d => ({ type: 'driver', id: d.id, title: d.name, sub: d.phone })),
    ...db.cars.filter(c => hit(c.model) || hit(c.plate)).slice(0, 4).map(c => ({ type: 'car', id: c.id, title: c.model, sub: c.plate }))
  ];
}

/* ---------- state changes ---------- */
function log(type, text) {
  const db = store.get();
  db.activity.unshift({ at: new Date().toISOString(), type, text });
  db.activity = db.activity.slice(0, 200);
}

function setStatus(ref, status) {
  const db = store.get();
  const b = db.bookings.find(x => x.ref === ref);
  if (!b) throw new Error('Booking not found');
  if (!STATUS.includes(status)) throw new Error('Unknown status');
  const driver = b.driverId && db.drivers.find(d => d.id === b.driverId);
  const car = driver && db.cars.find(c => c.id === driver.carId);
  if (status === 'on_way' && driver) { driver.status = 'on_trip'; if (car) car.status = 'in_use'; }
  if (['completed', 'cancelled'].includes(status) && driver) {
    driver.status = 'available'; if (car && car.status === 'in_use') car.status = 'available';
    if (status === 'completed') driver.tripsWeek += 1;
  }
  if (status === 'cancelled' && b.status !== 'cancelled') { b.refund = b.amount; b.amount = 0; if (b.payStatus === 'paid') b.payStatus = 'refunded'; }
  if (status === 'awaiting') b.driverId = null;
  b.status = status;
  log('status', `${ref} → ${status}`);
  store.save();
  return b;
}

function assign(ref, driverId) {
  const db = store.get();
  const b = db.bookings.find(x => x.ref === ref);
  const d = db.drivers.find(x => x.id === driverId);
  if (!b || !d) throw new Error('Booking or driver not found');
  if (d.status !== 'available') throw new Error('Driver is not available');
  const car = db.cars.find(c => c.id === d.carId);
  b.driverId = d.id;
  if (car) b.vehicle = { first: 'S-Class', business: 'E-Class', van: 'V-Class' }[car.use] || car.model;
  if (b.status === 'awaiting' || b.status === 'confirmed') b.status = 'assigned';
  log('assign', `${ref} → ${d.name}`);
  store.save();
  return b;
}

function autoAssign() {
  const { waiting, drivers: free } = dispatch();
  const done = [];
  const pool = [...free];
  for (const b of waiting.sort((a, c) => a.pickupAt.localeCompare(c.pickupAt))) {
    // nearest available driver whose car matches the class, otherwise the nearest one
    let i = pool.findIndex(d => d.car && d.car.use === b.classId);
    if (i < 0) i = 0;
    if (!pool[i]) break;
    assign(b.ref, pool[i].id);
    done.push({ ref: b.ref, driver: pool[i].name });
    pool.splice(i, 1);
  }
  return done;
}

function nextRef() {
  const db = store.get();
  const n = db.meta.nextRef++;
  return `TB-${n}`;
}

function createBooking(input) {
  const db = store.get();
  const service = ['transfer', 'hourly', 'city', 'rental', 'airport'].includes(input.service) ? input.service : 'transfer';
  let customer = db.customers.find(c => c.mobile.replace(/\s/g, '') === String(input.mobile || '').replace(/\s/g, ''));
  if (!customer) {
    if (!input.name || !input.mobile) throw new Error('Customer name and mobile are required');
    customer = { id: 'u' + Date.now().toString(36), name: input.name, mobile: input.mobile, type: input.type || 'private', lang: input.lang || 'en', pastBookings: 0, pastSpent: 0, createdAt: new Date().toISOString() };
    db.customers.push(customer);
  }
  const cls = db.pricing.transfer.find(c => c.id === input.classId);
  const car = db.pricing.rental.find(c => c.id === input.carId);
  const hours = Math.max(1, parseInt(input.hours, 10) || 3);
  const days = Math.max(1, parseInt(input.days, 10) || 1);
  let amount = 0;
  if (service === 'rental' && car) amount = (days >= 7 ? car.week : car.perDay) * days;
  else if (service === 'hourly' && cls) amount = cls.hourly * hours;
  else if (cls) amount = cls.airport;
  if (input.amount !== undefined && input.amount !== '') amount = Number(input.amount) || 0;
  const pickupAt = new Date(`${input.date}T${input.time || '12:00'}:00+04:00`);
  if (isNaN(pickupAt)) throw new Error('Invalid date or time');
  const b = {
    ref: nextRef(), service, label: service === 'transfer' ? 'airport' : service, customerId: customer.id,
    pickupAt: pickupAt.toISOString(), pickup: String(input.pickup || '').slice(0, 200), dropoff: String(input.dropoff || '').slice(0, 200),
    flight: String(input.flight || '').toUpperCase().slice(0, 10), classId: cls ? cls.id : '', carId: car ? car.id : '',
    vehicle: car ? car.name : cls ? cls.cars : '', hours: service === 'hourly' ? hours : undefined, days: service === 'rental' ? days : undefined,
    driverId: null, status: service === 'rental' ? 'confirmed' : 'awaiting', amount: r3(amount), method: input.method || 'card',
    payStatus: input.method === 'invoice' ? 'invoice' : 'pending', source: 'dashboard', createdAt: new Date().toISOString()
  };
  db.bookings.push(b);
  log('create', `${b.ref} created`);
  store.save();
  return b;
}

module.exports = {
  STATUS, TABS, dayKey, todayKey, addDays, needsDriver,
  bookings, tabCounts, overview, dispatch, fleet, drivers, customers, payments, search, enrich,
  setStatus, assign, autoAssign, createBooking, log
};
