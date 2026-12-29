/**
 * Pulls new bookings from the website (thebillion-website) every few seconds.
 * Needs WEBSITE_URL and WEBSITE_ADMIN_TOKEN in .env. Safe to leave off.
 */
const store = require('./store');
const app = require('../config/app');
const { log } = require('./data');

const LABEL = { transfer: 'airport', rental: 'rental', airport: 'fast_lounge' };

async function pull() {
  const { url, token } = app.website;
  if (!url || !token) return 0;
  const res = await fetch(url.replace(/\/$/, '') + '/api/admin/bookings', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('Website responded ' + res.status);
  const { items = [] } = await res.json();
  const db = store.get();
  let added = 0, updated = 0;
  for (const w of items) {
    const known = db.bookings.find(b => b.ref === w.ref);
    if (known) {
      // payment made later on the website checkout (/pay/:ref)
      if (w.payment && known.payStatus !== 'paid') { known.payStatus = 'paid'; known.method = String(w.payment.method || 'card').toLowerCase(); updated++; }
      continue;
    }
    const mobile = (w.customer?.mobile || '').replace(/\D/g, '').slice(-8);
    let c = db.customers.find(x => !x.closed && mobile.length === 8 && String(x.mobile).replace(/\D/g, '').slice(-8) === mobile);
    if (!c) {
      c = { id: 'u' + Date.now().toString(36) + added, name: w.customer?.name || 'Guest', mobile: w.customer?.mobile || '', type: 'guest', lang: w.lang || 'en', pastBookings: 0, pastSpent: 0, createdAt: w.createdAt };
      db.customers.push(c);
    }
    const t = w.trip || {};
    const date = t.date || t.from || w.createdAt.slice(0, 10);
    const service = w.type === 'transfer' && t.mode === 'hourly' ? 'hourly' : w.type;
    const cls = db.pricing.transfer.find(x => x.id === t.classId);
    const car = db.pricing.rental.find(x => x.id === t.carId);
    db.bookings.push({
      ref: w.ref, service, label: service === 'hourly' ? 'hourly' : LABEL[w.type] || w.type, customerId: c.id,
      pickupAt: new Date(`${date}T${t.time || '09:00'}:00+04:00`).toISOString(),
      pickup: t.pickup || '', dropoff: t.dropoff || '', pickupGeo: t.pickupGeo || null, dropoffGeo: t.dropoffGeo || null, flight: (t.flight || '').toUpperCase(), classId: t.classId || '', carId: t.carId || '',
      vehicle: car ? car.name : cls ? cls.cars : '', driverId: null, status: w.type === 'rental' ? 'confirmed' : 'awaiting',
      amount: w.price?.total || 0, method: w.payment ? String(w.payment.method || 'card').toLowerCase() : 'card', payStatus: w.payment ? 'paid' : 'pending', source: 'website', notes: w.customer?.notes || '', createdAt: w.createdAt
    });
    added++;
  }
  // contact form messages
  try {
    const mres = await fetch(url.replace(/\/$/, '') + '/api/admin/messages', { headers: { Authorization: `Bearer ${token}` } });
    if (mres.ok) {
      const { items: msgs = [] } = await mres.json();
      db.messages = db.messages || [];
      for (const m of msgs) if (!db.messages.some(x => x.id === m.id)) { db.messages.push({ ...m, done: false }); updated++; }
    }
  } catch { /* messages are optional */ }
  if (added) log('sync', `${added} booking(s) from the website`);
  if (added || updated) store.save();
  return added;
}

function start() {
  if (!app.website.url || !app.website.token) { console.log('[sync] Website sync is off (set WEBSITE_URL and WEBSITE_ADMIN_TOKEN to turn it on).'); return; }
  const run = () => pull().then(n => n && console.log(`[sync] +${n} booking(s) from the website`)).catch(e => console.warn('[sync]', e.message));
  run();
  setInterval(run, app.website.everySeconds * 1000);
  console.log(`[sync] Pulling bookings from ${app.website.url} every ${app.website.everySeconds}s`);
}
module.exports = { start, pull };
