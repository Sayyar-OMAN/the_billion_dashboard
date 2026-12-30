/** Overview page: today's KPIs, last 7 days, fleet status, items that need attention, today's bookings. */
const { dayKey, todayKey, addDays, dayStart, sum, pct } = require('../lib/util');
const { loadPeople, loadBookings, enrichWith, sortList, awaitingWhere } = require('./common.service');

async function overview() {
  const t = todayKey(), y = addDays(t, -1);
  const soon = new Date(Date.now() + 3 * 3600e3), hourAgo = new Date(Date.now() - 3600e3);
  const [P, recent, awaiting, pending] = await Promise.all([
    loadPeople(),
    loadBookings('pickup_at >= ? AND pickup_at < ?', [dayStart(addDays(t, -6)), dayStart(addDays(t, 1))]),
    loadBookings(awaitingWhere.replace('pickup_at > ?', 'pickup_at > ? AND pickup_at < ?'), [hourAgo, soon]),
    loadBookings("pay_status = 'pending' AND status <> 'cancelled' ORDER BY pickup_at")
  ]);
  const on = (k, b) => dayKey(b.pickupAt) === k;
  const live = b => b.status !== 'cancelled';
  const today = recent.filter(b => on(t, b)), yest = recent.filter(b => on(y, b));
  const revToday = sum(today.filter(live), b => b.amount), revYest = sum(yest.filter(live), b => b.amount);
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)).map(k => ({
    key: k, total: sum(recent.filter(b => on(k, b) && live(b)), b => b.amount), count: recent.filter(b => on(k, b) && live(b)).length
  }));
  const fleet = ['in_use', 'available', 'maintenance'].map(s => ({ status: s, count: P.cars.filter(c => c.status === s).length }));

  const attention = [
    ...awaiting.map(b => ({ kind: 'awaiting', ref: b.ref, at: b.pickupAt })),
    ...P.drivers.filter(d => d.docs === 'expiring').map(d => ({ kind: 'docs', id: d.id, name: d.name, note: d.docNote })),
    ...P.cars.filter(c => c.status === 'maintenance' || c.km >= c.serviceDueKm - 500).map(c => ({ kind: 'service', id: c.id, name: c.model, plate: c.plate })),
    ...pending.map(b => ({ kind: 'payment', ref: b.ref, amount: b.amount }))
  ];
  return {
    kpi: {
      bookingsToday: today.length, bookingsDelta: pct(today.length, yest.length),
      carsOnRoad: P.cars.filter(c => c.status === 'in_use').length, carsTotal: P.cars.length,
      driversOnline: P.drivers.filter(d => d.status !== 'off').length, driversTotal: P.drivers.length,
      revenueToday: revToday, revenueDelta: pct(revToday, revYest)
    },
    days, fleet, attention,
    live: sortList(recent.filter(b => on(t, b)).map(enrichWith(P))).slice(0, 10)
  };
}

module.exports = { overview };
