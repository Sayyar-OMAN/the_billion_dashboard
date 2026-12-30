/** Prices: transfer classes, rental cars, airport services. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const trips = require('../lib/trips');

async function loadPricing() {
  const [t, r, a] = await Promise.all([
    db.q('SELECT * FROM transfer_classes ORDER BY sort_order, id'), db.q('SELECT * FROM rental_cars ORDER BY sort_order, id'), db.q('SELECT * FROM airport_services ORDER BY sort_order, id')
  ]);
  return {
    transfer: t.map(rows.transferClass).map(c => ({ id: c.id, name: c.name, cars: c.cars, airport: c.oneWay, hourly: c.hourly, perKm: c.perKm, freeWait: c.freeWait })),
    rental: r.map(rows.rentalCar).map(c => ({ id: c.id, name: c.name, perDay: c.perDay, week: c.week, deposit: c.deposit })),
    airport: a.map(rows.airportService).map(s => ({ id: s.id, name: s.name, price: s.price, live: s.live }))
  };
}

// Pricing page fields → columns. A field that is not sent keeps its stored value; an empty or non-numeric one is refused (400)
// instead of being saved as 0. The page sends strings such as "34.500" and booleans for `live`.
const PRICE_GROUPS = {
  transfer: { table: 'transfer_classes', label: 'Transfer', fields: { airport: 'one_way', hourly: 'hourly', perKm: 'per_km', freeWait: 'free_wait' }, ints: ['freeWait'] },
  rental: { table: 'rental_cars', label: 'Rental', fields: { perDay: 'per_day', week: 'week', deposit: 'deposit' }, ints: [] },
  airport: { table: 'airport_services', label: 'Airport service', fields: { price: 'price' }, ints: [], live: true }
};
async function savePricing(p) {
  const bad = msg => Object.assign(new Error(msg), { status: 400 });
  await db.tx(async c => {
    for (const [group, g] of Object.entries(PRICE_GROUPS)) {
      if (p[group] === undefined) continue;
      if (!Array.isArray(p[group])) throw bad(`${g.label} prices must be a list`);
      for (const x of p[group]) {
        const id = x && typeof x.id === 'string' ? x.id : '';
        if (!id || !await c.one(`SELECT id FROM ${g.table} WHERE id = ? FOR UPDATE`, [id])) throw bad(`${g.label} "${id}" not found`);
        const set = {};
        for (const [field, col] of Object.entries(g.fields)) {
          const v = x[field];
          if (v === undefined) continue; // not sent → keep the stored value
          const num = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN;
          const max = g.ints.includes(field) ? 32767 : 9999999.999; // SMALLINT / DECIMAL(10,3)
          if (!Number.isFinite(num) || num < 0 || num > max) throw bad(`${g.label} "${id}": ${field} must be a number from 0 to ${max}`);
          set[col] = g.ints.includes(field) ? Math.round(num) : Math.round(num * 1000) / 1000;
        }
        if (g.live && typeof x.live === 'boolean') set.live = x.live ? 1 : 0; // live changes only when a boolean is sent
        const cols = Object.keys(set);
        if (cols.length) await c.run(`UPDATE ${g.table} SET ${cols.map(k => `\`${k}\` = ?`).join(', ')} WHERE id = ?`, [...cols.map(k => set[k]), id]);
      }
    }
    await trips.log(c, 'pricing', 'Prices updated');
  });
  return loadPricing();
}

module.exports = { loadPricing, savePricing };
