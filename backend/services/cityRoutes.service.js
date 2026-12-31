/** City-to-city routes (Muscat → other cities) with their trips and revenue. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const { r3, newId } = require('../lib/util');
const { txt, num } = require('./input');

const getRoute = async id => rows.route(await db.one('SELECT * FROM routes WHERE id = ?', [id]));

async function routes() {
  const list0 = (await db.q('SELECT * FROM routes ORDER BY km')).map(rows.route);
  const cityTrips = await db.q("SELECT dropoff, amount FROM bookings WHERE label = 'city' AND status <> 'cancelled'");
  const list = list0.map(r => ({ ...r, trips: cityTrips.filter(b => String(b.dropoff || '').toLowerCase().includes(r.to.toLowerCase())).length }));
  return { list, kpi: { routes: list.length, live: list.filter(r => r.live).length, trips: cityTrips.length, revenue: r3(cityTrips.reduce((t, b) => t + Number(b.amount || 0), 0)) } };
}

/** form fields → [from, to, km, hours, prices JSON] (the same checks for add and edit) */
function routeFields(b) {
  const from = txt(b.from, 40) || 'Muscat', to = txt(b.to, 40);
  if (!to) throw new Error('Destination is required');
  return [from, to, Math.round(num(b.km, 1)), num(b.hours || 0), JSON.stringify({ business: num(b.business), first: num(b.first), van: num(b.van) })];
}

async function saveRoute(b) {
  const [from, to, km, hours, prices] = routeFields(b);
  const data = [from, to, km, hours, b.live !== false ? 1 : 0, prices];
  const ex = b.id && await db.one('SELECT id FROM routes WHERE id = ?', [b.id]);
  const id = ex ? ex.id : newId('r');
  if (ex) await db.run('UPDATE routes SET from_city = ?, to_city = ?, km = ?, hours = ?, live = ?, prices = ? WHERE id = ?', [...data, id]);
  else await db.run('INSERT INTO routes (from_city, to_city, km, hours, live, prices, id) VALUES (?, ?, ?, ?, ?, ?, ?)', [...data, id]);
  return { route: await getRoute(id) };
}

/** edit a route: all fields; live stays as it is unless live: true / false is sent */
async function updateRoute(id, b) {
  const live = typeof b.live === 'boolean' ? (b.live ? 1 : 0) : null;
  const r = await db.run('UPDATE routes SET from_city = ?, to_city = ?, km = ?, hours = ?, prices = ?, live = COALESCE(?, live) WHERE id = ?', [...routeFields(b), live, id]);
  if (!r.affectedRows) throw new Error('Route not found');
  return { route: await getRoute(id) };
}

async function toggleRoute(id, live) {
  const r = await db.run('UPDATE routes SET live = ? WHERE id = ?', [live ? 1 : 0, id]);
  if (!r.affectedRows) throw new Error('Route not found');
  return { route: await getRoute(id) };
}

/**
 * Nothing refers to a route: a city booking keeps its own places and price (bookings.dropoff, amount, price),
 * so its history stays the same after the route is deleted.
 */
async function deleteRoute(id) {
  const r = await db.run('DELETE FROM routes WHERE id = ?', [id]);
  if (!r.affectedRows) throw new Error('Route not found');
  return { deleted: id };
}

module.exports = { routes, saveRoute, updateRoute, toggleRoute, deleteRoute };
