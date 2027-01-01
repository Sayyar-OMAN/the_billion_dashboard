/** Bookings: list (tabs + search), counts, detail, status changes, new bookings made by staff. */
const crypto = require('crypto');
const db = require('../lib/db');
const rows = require('../lib/rows');
const trips = require('../lib/trips');
const { locate, toGeo } = require('./geo.service');
const app = require('../config/app');
const { r3, key8, newId } = require('../lib/util');
const { loadPeople, loadBookings, enrichWith, sortList } = require('./common.service');
const { dispatch } = require('./dispatch.service');

const TABS = {
  all: () => true,
  upcoming: b => ['awaiting', 'assigned', 'confirmed'].includes(b.status),
  in_progress: b => b.status === 'on_way',
  completed: b => b.status === 'completed',
  cancelled: b => b.status === 'cancelled'
};

async function bookings({ tab = 'all', q = '' } = {}) {
  const ql = String(q || '').trim().toLowerCase();
  const [P, all] = await Promise.all([loadPeople(), loadBookings()]);
  return sortList(all.filter(TABS[tab] || TABS.all).map(enrichWith(P))
    .filter(b => !ql || [b.ref, b.customer?.name, b.customer?.mobile, b.driver?.name, b.pickup, b.dropoff, b.flight].join(' ').toLowerCase().includes(ql)));
}

async function tabCounts() {
  const all = await db.q('SELECT status, COUNT(*) n FROM bookings GROUP BY status');
  const by = Object.fromEntries(all.map(r => [r.status, r.n]));
  const n = (...s) => s.reduce((t, k) => t + (by[k] || 0), 0);
  return { all: n(...trips.STATUS), upcoming: n('awaiting', 'assigned', 'confirmed'), in_progress: n('on_way'), completed: n('completed'), cancelled: n('cancelled') };
}

/** → { tab, list, counts } (an unknown tab is "all") */
async function list({ tab, q }) {
  tab = TABS[tab] ? tab : 'all';
  const [items, counts] = await Promise.all([bookings({ tab, q }), tabCounts()]);
  return { tab, list: items, counts };
}

/** messages sent about a booking (website backend, services/notices.service.js): who, what, and how it went per channel */
async function noticesOf(ref) {
  const list = await db.q(`SELECT n.event, n.target, n.result, COALESCE(n.sent_at, n.created_at) at, d.name driver FROM notices n
    LEFT JOIN drivers d ON n.target LIKE 'driver:%' AND d.id = SUBSTRING(n.target, 8) WHERE n.ref = ? ORDER BY n.id`, [ref]);
  return list.map(n => ({ event: n.event.split(':')[0], to: n.target === 'customer' ? 'customer' : 'driver', driver: n.driver || undefined, result: n.result || {}, at: n.at }));
}

/** → { b, drivers, car, notices } or null */
async function detail(ref) {
  const [P, row] = await Promise.all([loadPeople(), db.one('SELECT * FROM bookings WHERE ref = ?', [ref])]);
  const b = rows.booking(row);
  if (!b) return null;
  const eb = enrichWith(P)(b);
  return { b: eb, drivers: (await dispatch(P)).drivers, car: eb.driver ? P.car.get(eb.driver.carId) || null : null, notices: await noticesOf(ref) };
}

const setStatus = (ref, status) => db.tx(c => trips.setStatus(c, ref, status));

const REF_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const reference = () => 'TB-' + Array.from(crypto.randomBytes(6), b => REF_ALPHA[b % REF_ALPHA.length]).join('');

async function createBooking(input) {
  // map points of the typed addresses (looked up before the transaction, never holding it)
  const [pickupGeo, dropoffGeo] = await Promise.all([locate(input.pickup), locate(input.dropoff)]).then(g => g.map(toGeo));
  return db.tx(async c => {
    const service = ['transfer', 'hourly', 'city', 'rental', 'airport'].includes(input.service) ? input.service : 'transfer';
    const mk = key8(input.mobile);
    let customer = mk.length === 8 ? rows.customer(await c.one('SELECT * FROM customers WHERE mobile_key = ? AND closed_at IS NULL LIMIT 1', [mk])) : null;
    if (!customer) {
      if (!input.name || !input.mobile || mk.length < 8) throw new Error('Customer name and mobile are required');
      customer = { id: newId('u'), name: String(input.name).slice(0, 80) };
      await c.run('INSERT INTO customers (id, name, mobile, mobile_key, type, lang, source) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [customer.id, customer.name, String(input.mobile).slice(0, 30), mk, ['private', 'corporate', 'guest'].includes(input.type) ? input.type : 'private', input.lang === 'ar' ? 'ar' : 'en', 'dashboard']);
    }
    const cls = rows.transferClass(await c.one('SELECT * FROM transfer_classes WHERE id = ?', [input.classId || '']) || {});
    const carRow = await c.one('SELECT * FROM rental_cars WHERE id = ?', [input.carId || '']);
    const car = carRow && rows.rentalCar(carRow);
    const hasCls = !!cls.id;
    const hours = Math.max(1, parseInt(input.hours, 10) || 3);
    const days = Math.max(1, parseInt(input.days, 10) || 1);
    // price before VAT, then VAT like the website quote (same price JSON: currency, lines, subtotal, vat, total)
    const lines = [];
    if (service === 'rental' && car) { const unit = days >= 7 ? car.week : car.perDay; lines.push({ key: 'rental', label: car.name, qty: days, unit, amount: r3(unit * days) }); }
    else if (service === 'hourly' && hasCls) lines.push({ key: 'hourly', label: cls.name, qty: hours, unit: cls.hourly, amount: r3(cls.hourly * hours) });
    else if (hasCls) lines.push({ key: 'oneway', label: cls.name, qty: 1, unit: cls.oneWay, amount: cls.oneWay });
    let subtotal = r3(lines.reduce((t, l) => t + l.amount, 0)), vat = r3(subtotal * app.vatRate), total = r3(subtotal + vat);
    if (input.amount !== undefined && input.amount !== '') {
      // a price typed by staff is the total the customer pays (VAT included), as on the website
      total = r3(Number(input.amount) || 0); subtotal = r3(total / (1 + app.vatRate)); vat = r3(total - subtotal);
      lines.splice(0, lines.length, { key: 'manual', label: lines[0]?.label || service, qty: 1, unit: subtotal, amount: subtotal });
    }
    const price = { currency: app.currency, lines, subtotal, vat, total };
    const pickupAt = new Date(`${input.date}T${input.time || '12:00'}:00+04:00`);
    if (isNaN(pickupAt)) throw new Error('Invalid date or time');
    // hard-to-guess reference like the website's (TB- + 6 letters/digits, no 0/O/1/I): /pay/:ref and tracking stay private
    let ref = reference();
    while (await c.one('SELECT ref FROM bookings WHERE ref = ?', [ref])) ref = reference();
    const method = ['card', 'cash', 'invoice', 'visa', 'mastercard', 'apple_pay'].includes(input.method) ? input.method : 'card';
    await c.run(`INSERT INTO bookings (ref, service, label, customer_id, pickup_at, pickup, dropoff, pickup_geo, dropoff_geo, flight, class_id, car_id, vehicle, hours, days, driver_id, status, amount, price, method, pay_status, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 'dashboard')`, [
      ref, service, service === 'transfer' ? 'airport' : service, customer.id, pickupAt, String(input.pickup || '').slice(0, 200), String(input.dropoff || '').slice(0, 200),
      pickupGeo ? JSON.stringify(pickupGeo) : null, dropoffGeo ? JSON.stringify(dropoffGeo) : null,
      String(input.flight || '').toUpperCase().slice(0, 10), hasCls ? cls.id : '', car ? car.id : '', car ? car.name : hasCls ? cls.cars : '',
      service === 'hourly' ? hours : null, service === 'rental' ? days : null, service === 'rental' ? 'confirmed' : 'awaiting', total, JSON.stringify(price), method,
      method === 'invoice' ? 'invoice' : 'pending'
    ]);
    await trips.log(c, 'create', `${ref} created`);
    return trips.getBooking(c, ref);
  });
}

module.exports = { list, detail, setStatus, createBooking };
