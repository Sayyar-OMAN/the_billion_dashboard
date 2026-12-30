/** Top-bar search: bookings, customers, drivers and cars (at least 2 characters). */
const { loadPeople, loadBookings, enrichWith } = require('./common.service');

async function search(q) {
  const ql = String(q || '').trim().toLowerCase();
  if (ql.length < 2) return [];
  const like = `%${ql}%`;
  const hit = s => String(s || '').toLowerCase().includes(ql);
  const [P, bk] = await Promise.all([loadPeople(), loadBookings('ref LIKE ? OR flight LIKE ? OR customer_id IN (SELECT id FROM customers WHERE name LIKE ?) ORDER BY pickup_at DESC LIMIT 6', [like, like, like])]);
  const bks = bk.map(enrichWith(P));
  return [
    ...bks.map(b => ({ type: 'booking', id: b.ref, title: b.ref, sub: `${b.customer?.name || ''} · ${b.pickup}` })),
    ...P.customers.filter(c => hit(c.name) || hit(c.mobile)).slice(0, 4).map(c => ({ type: 'customer', id: c.id, title: c.name, sub: c.mobile })),
    ...P.drivers.filter(d => hit(d.name)).slice(0, 4).map(d => ({ type: 'driver', id: d.id, title: d.name, sub: d.phone })),
    ...P.cars.filter(c => hit(c.model) || hit(c.plate)).slice(0, 4).map(c => ({ type: 'car', id: c.id, title: c.model, sub: c.plate }))
  ];
}

module.exports = { search };
