/** Prices: transfer classes, rental cars, airport services; name, seats, bags and photo of a class or rental car. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const trips = require('../lib/trips');
const files = require('./files.service');

async function loadPricing() {
  const [t, r, a] = await Promise.all([
    db.q('SELECT * FROM transfer_classes ORDER BY sort_order, id'), db.q('SELECT * FROM rental_cars ORDER BY sort_order, id'), db.q('SELECT * FROM airport_services ORDER BY sort_order, id')
  ]);
  return {
    transfer: t.map(rows.transferClass).map(c => ({ id: c.id, name: c.name, cars: c.cars, seats: c.seats, bags: c.bags, img: c.img, photo: c.photo, airport: c.oneWay, hourly: c.hourly, perKm: c.perKm, freeWait: c.freeWait })),
    rental: r.map(rows.rentalCar).map(c => ({ id: c.id, name: c.name, seats: c.seats, bags: c.bags, img: c.img, photo: c.photo, perDay: c.perDay, week: c.week, deposit: c.deposit })),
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

// Name, seats, bags and photo of one transfer class or rental car (the "Edit" dialog on the pricing page).
// A class has its name in English and Arabic; a rental car has one name (its model). Fields not sent keep their value.
const DETAIL_GROUPS = {
  transfer: { table: 'transfer_classes', label: 'Class', twoNames: true },
  rental: { table: 'rental_cars', label: 'Car', twoNames: false }
};
const NAME_MAX = 40;
async function saveDetails(group, id, b = {}) {
  const g = Object.hasOwn(DETAIL_GROUPS, group) ? DETAIL_GROUPS[group] : null;
  const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
  if (!g) throw fail('Not found', 404);
  const row = await db.one(`SELECT * FROM ${g.table} WHERE id = ?`, [String(id)]);
  if (!row) throw fail(`${g.label} "${id}" not found`, 404);
  const text = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const set = {};
  if (b.name !== undefined) {
    if (g.twoNames) {
      const en = text(b.name?.en), ar = text(b.name?.ar);
      if (!en || !ar) throw fail('Write the name in English and in Arabic');
      if (en.length > NAME_MAX || ar.length > NAME_MAX) throw fail(`The name can be at most ${NAME_MAX} characters`);
      set.name = JSON.stringify({ en, ar });
    } else {
      const name = text(b.name);
      if (!name) throw fail('Write the name');
      if (name.length > 80) throw fail('The name can be at most 80 characters');
      set.name = name;
    }
  }
  for (const [k, min, label] of [['seats', 1, 'Passengers'], ['bags', 0, 'Bags']]) {
    if (b[k] === undefined) continue;
    const n = typeof b[k] === 'number' || (typeof b[k] === 'string' && b[k].trim() !== '') ? Number(b[k]) : NaN;
    if (!Number.isInteger(n) || n < min || n > 20) throw fail(`${label} must be a whole number from ${min} to 20`);
    set[k] = n;
  }
  // the photo is uploaded last, once everything else is valid; the old uploaded photo is removed after the save
  let old = '';
  if (b.photo) { set.photo = (await files.upload('cars', b.photo, `${group}-${row.id}`)).url; old = row.photo; }
  else if (b.removePhoto === true) { set.photo = ''; old = row.photo; }
  const cols = Object.keys(set);
  if (cols.length) {
    await db.tx(async c => {
      await c.run(`UPDATE ${g.table} SET ${cols.map(k => `\`${k}\` = ?`).join(', ')} WHERE id = ?`, [...cols.map(k => set[k]), row.id]);
      const name = g.twoNames ? (row.name?.en || row.id) : row.name;
      await trips.log(c, 'pricing', `${g.label} details updated: ${name}`);
    });
    if (old && old !== set.photo) files.remove(old);
  }
  return loadPricing();
}

module.exports = { loadPricing, savePricing, saveDetails };
