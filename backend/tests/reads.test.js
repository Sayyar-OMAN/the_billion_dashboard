/** Read models the React pages load (shapes + no secrets leaked) */
const { signIn, staff } = require('./helpers');
const app = require('../server');
const db = require('../lib/db');

let get;
const HASH = /[0-9a-f]{32}:[0-9a-f]{128}/;
beforeAll(async () => { const s = staff(app, await signIn(app)); get = p => s('get', p); });
afterAll(() => db.close());

test('config + badges', async () => {
  expect((await get('/api/config')).body).toMatchObject({ ok: true, name: 'The Billion', currency: 'OMR', vatRate: 0.05, driverShare: 0.6, timezone: 'Asia/Muscat', googleMapsKey: '' });
  const b = (await get('/api/badges')).body;
  expect(b.messages).toBeGreaterThanOrEqual(2); // m1 + pw-demo are open in the seed
  expect(typeof b.dispatch).toBe('number');
});
test('overview: KPIs, 7 days, fleet, attention list', async () => {
  const o = (await get('/api/overview')).body.o;
  expect(o.kpi).toMatchObject({ carsTotal: 12, driversTotal: 7 });
  expect(o.days).toHaveLength(7);
  expect(o.fleet.map(f => f.status)).toEqual(['in_use', 'available', 'maintenance']);
  expect(o.attention.some(a => a.kind === 'docs' && a.id === 'd3')).toBe(true);
});
describe('bookings', () => {
  test('all + tab counts; customer and driver attached without secrets', async () => {
    const r = await get('/api/bookings');
    expect(r.body.tab).toBe('all');
    expect(r.body.counts.all).toBe(r.body.list.length);
    const b = r.body.list.find(x => x.ref === 'TB-7Q4K2M');
    expect(b.customer).toMatchObject({ id: 'u1', name: 'A. Al Harthy' });
    expect(b.customer.password).toBeUndefined();
    expect(b.driver).toMatchObject({ id: 'd2', hasPin: true });
    expect(b.driver.pin).toBeUndefined();
    expect(JSON.stringify(r.body)).not.toMatch(HASH);
  });
  test.each(['upcoming', 'in_progress', 'completed', 'cancelled'])('tab %s', async tab => {
    const r = await get('/api/bookings?tab=' + tab);
    const ok = { upcoming: s => ['awaiting', 'assigned', 'confirmed'].includes(s), in_progress: s => s === 'on_way', completed: s => s === 'completed', cancelled: s => s === 'cancelled' }[tab];
    expect(r.body.list.length).toBe(r.body.counts[tab]);
    expect(r.body.list.every(b => ok(b.status))).toBe(true);
  });
  test('unknown tab → all; search by flight / customer name', async () => {
    expect((await get('/api/bookings?tab=hack')).body.tab).toBe('all');
    expect((await get('/api/bookings?q=wy%20102')).body.list.map(b => b.ref)).toContain('TB-20481');
    expect((await get('/api/bookings?q=hassan')).body.list.every(b => /hassan/i.test(b.customer.name))).toBe(true);
  });
  test('detail and 404', async () => {
    const r = await get('/api/bookings/TB-20481');
    expect(r.body.b).toMatchObject({ ref: 'TB-20481', status: 'on_way', driver: { id: 'd1' } });
    expect(r.body.car).toMatchObject({ id: 'c1' });
    expect(Array.isArray(r.body.drivers)).toBe(true);
    expect((await get('/api/bookings/TB-NOPE')).status).toBe(404);
  });
});
test('dispatch: waiting jobs need a driver; every driver listed, online first, then on a trip, then offline', async () => {
  const d = (await get('/api/dispatch')).body.d;
  expect(d.waiting.every(b => b.status === 'awaiting' && b.service !== 'rental')).toBe(true);
  const rank = { available: 0, on_trip: 1, off: 2 };
  const ranks = d.drivers.map(x => rank[x.status]);
  expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  expect(new Set(d.drivers.map(x => x.status))).toEqual(new Set(['available', 'on_trip', 'off']));
  expect(d.drivers.find(x => x.id === 'd1').loc).toMatchObject({ lat: 23.6012, lng: 58.2901 }); // last GPS point, for the map
  expect(d.drivers.every(x => x.pin === undefined)).toBe(true);
  // each driver's running trips (for "busy then" on the page): d5 drives TB-20484
  expect(d.drivers.find(x => x.id === 'd5').trips).toEqual(expect.arrayContaining([expect.objectContaining({ ref: 'TB-20484', pickupAt: expect.any(String) })]));
  expect(d.drivers.find(x => x.id === 'd6').trips).toEqual([]);
});
test('fleet + drivers (no PIN hashes)', async () => {
  const f = (await get('/api/fleet')).body.f;
  expect(f.kpi.total).toBe(12);
  const d = (await get('/api/drivers')).body;
  expect(d.d.list).toHaveLength(7);
  expect(d.d.list.find(x => x.id === 'd2')).toMatchObject({ hasPin: true, car: { id: 'c2' } });
  expect(d.d.list.find(x => x.id === 'd3').documents.permit).toMatchObject({ status: 'valid' });
  expect(JSON.stringify(d)).not.toMatch(HASH);
  expect(d.cars).toHaveLength(12);
});
test('customers: totals, app flag, no password hashes; search', async () => {
  const c = (await get('/api/customers')).body.c;
  expect(c.kpi.total).toBe(12);
  expect(c.list.find(x => x.id === 'u1')).toMatchObject({ hasApp: true });
  expect(JSON.stringify(c)).not.toMatch(HASH);
  expect((await get('/api/customers?q=oman%20air')).body.c.list.map(x => x.id)).toEqual(['u3']);
});
test('pricing, payments, routes, messages, promos, accounts', async () => {
  const p = (await get('/api/pricing')).body.pricing;
  expect(p.transfer.find(x => x.id === 'first')).toMatchObject({ airport: 32, hourly: 35, perKm: 0.7, freeWait: 60 });
  expect(p.airport.find(x => x.id === 'land-leave').live).toBe(false);
  const pay = (await get('/api/payments')).body.p;
  expect(pay.kpi).toHaveProperty('dueDrivers');
  expect(pay.lastPayout).toBeTruthy();
  expect((await get('/api/routes')).body.r.list).toHaveLength(6);
  const m = (await get('/api/messages')).body.m;
  expect(m.list.map(x => x.id)).toEqual(expect.arrayContaining(['m1', 'm2', 'pw-demo']));
  const pr = (await get('/api/promos')).body.p;
  expect(pr.list.find(x => x.code === 'NATIONALDAY').state).toBe('paused');
  expect(pr.list.find(x => x.code === 'WELCOME10').state).toBe('active');
  expect((await get('/api/accounts')).body.a.list.map(a => a.id).sort()).toEqual(['a1', 'a2']);
});
test('search (2+ letters) and live feed', async () => {
  expect((await get('/api/search?q=a')).body.results).toEqual([]);
  const r = (await get('/api/search?q=khalid')).body.results;
  expect(r).toEqual(expect.arrayContaining([{ type: 'driver', id: 'd2', title: 'Khalid Al Balushi', sub: expect.any(String) }]));
  expect((await get('/api/search?q=12345')).body.results.some(x => x.type === 'car' && x.id === 'c1')).toBe(true);
  const l = (await get('/api/live?since=' + encodeURIComponent(new Date(Date.now() - 86400e3 * 365).toISOString()))).body;
  expect(l).toMatchObject({ ok: true, fresh: expect.any(Array), awaiting: expect.any(Number) });
  expect((await get('/api/live?since=garbage')).status).toBe(200);
});
