/** Payments: transactions with KPIs, what is owed to drivers, recording a driver payout, CSV export. */
const db = require('../lib/db');
const trips = require('../lib/trips');
const app = require('../config/app');
const { dayKey, todayKey, r3, sum } = require('../lib/util');
const { loadPeople, loadBookings, enrichWith, sortList, getMeta, setMeta } = require('./common.service');
const { loadPricing } = require('./pricing.service');
const locales = { en: require('../locales/en'), ar: require('../locales/ar') };

const doneAt = b => b.tripTimes?.completed || b.tripTimes?.no_show || b.pickupAt;
async function payments() {
  const [P, pricing, all, lastPayout] = await Promise.all([loadPeople(), loadPricing(), loadBookings(), getMeta('lastDriverPayout')]);
  const month = todayKey().slice(0, 7);
  const inMonth = b => dayKey(b.pickupAt).slice(0, 7) === month;
  const since = lastPayout || '1970-01-01';
  // owed = trips finished (completed or no-show) after the last payout, by the time they finished — a trip finished before its
  // planned pickup time is paid once, and no-shows are paid like in the driver app
  const owed = all.filter(b => (b.status === 'completed' || b.noShow) && b.driverId && doneAt(b) > since);
  const tx = sortList(all.filter(b => new Date(b.pickupAt) <= Date.now() + 2 * 86400e3).map(enrichWith(P)));
  return {
    tx,
    kpi: {
      collected: sum(all.filter(b => inMonth(b) && b.payStatus === 'paid'), b => b.amount),
      pending: sum(all.filter(b => ['pending', 'invoice'].includes(b.payStatus) && b.status !== 'cancelled'), b => b.amount),
      deposits: sum(all.filter(b => b.service === 'rental' && ['confirmed', 'on_way'].includes(b.status)), b => (pricing.rental.find(r => r.id === b.carId) || {}).deposit || 0),
      dueDrivers: r3(sum(owed, b => b.amount) * app.driverShare), owedCount: owed.length
    },
    lastPayout
  };
}

async function recordPayout(user) {
  const p = await payments();
  if (!p.kpi.dueDrivers) throw new Error('Nothing is due');
  const now = new Date();
  // the payout covers every trip it paid: if a paid trip's time is later than now (an old trip closed without a finish
  // time counts at its pickup), the marker moves past it, so it is never owed twice
  const since = p.lastPayout || '1970-01-01';
  const paid = (await loadBookings()).filter(b => (b.status === 'completed' || b.noShow) && b.driverId && doneAt(b) > since);
  const until = [now.toISOString(), ...paid.map(doneAt)].sort().pop();
  await db.tx(async c => {
    await c.run('INSERT INTO payouts (at, amount, trips, by_user) VALUES (?, ?, ?, ?)', [now, p.kpi.dueDrivers, p.kpi.owedCount, user?.email || '']);
    await setMeta(c, 'lastDriverPayout', until);
    await trips.log(c, 'payout', `Drivers paid ${p.kpi.dueDrivers}`);
  });
  return { amount: p.kpi.dueDrivers };
}

/** payments as CSV (labels in 'en' or 'ar') → { filename, csv } — csv starts with a UTF-8 BOM so Excel reads Arabic */
async function paymentsCsv(lang) {
  const L = locales[lang === 'ar' ? 'ar' : 'en'];
  const t = (grp, k) => (L[grp] && L[grp][k]) || (locales.en[grp] && locales.en[grp][k]) || k;
  const rows = (await payments()).tx.map(b => [b.ref, b.customer?.name, t('service', b.label), t('method', b.method) + (b.card ? ` ${b.card}` : ''), dayKey(b.pickupAt), t('pay', b.payStatus), (b.amount || b.refund || 0).toFixed(3)]);
  const csv = [['Booking', 'Customer', 'Service', 'Method', 'Date', 'Payment', 'Amount (OMR)'], ...rows]
    .map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  return { filename: `thebillion-payments-${todayKey()}.csv`, csv: '\ufeff' + csv };
}

module.exports = { payments, recordPayout, paymentsCsv };
