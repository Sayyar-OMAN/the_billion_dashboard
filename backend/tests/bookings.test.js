/** Booking changes from the dashboard: status, new booking (phone desk), assign, auto-assign */
const { signIn, staff } = require('./helpers');
const app = require('../server');
const db = require('../lib/db');

let s;
const day = (n = 0) => new Date(Date.now() + 4 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const row = ref => db.one('SELECT * FROM bookings WHERE ref = ?', [ref]);
beforeAll(async () => { s = staff(app, await signIn(app)); });
afterAll(() => db.close());

describe('POST /api/bookings (new booking)', () => {
  test('known customer by mobile, First class one way: price from the class, sequential reference', async () => {
    const r = await s('post', '/api/bookings', { service: 'transfer', mobile: '91234567', classId: 'first', date: day(3), time: '08:15', pickup: 'Al Mouj', dropoff: 'Airport', flight: 'wy 101', method: 'cash' });
    expect(r.status).toBe(200);
    expect(r.body.booking.ref).toMatch(/^TB-[A-HJ-NP-Z2-9]{6}$/); // random, like website references (not guessable)
    expect(r.body.booking.price).toEqual({ currency: 'OMR', lines: [{ key: 'oneway', label: { en: 'First', ar: 'فيرست' }, qty: 1, unit: 32, amount: 32 }], subtotal: 32, vat: 1.6, total: 33.6 });
    expect(r.body.booking).toMatchObject({ service: 'transfer', label: 'airport', customerId: 'u1', amount: 33.6, status: 'awaiting', method: 'cash', payStatus: 'pending', source: 'dashboard', flight: 'WY 101', vehicle: 'S-Class' });
    expect(r.body.booking.pickupAt).toBe(`${day(3)}T04:15:00.000Z`);
    const next = await s('post', '/api/bookings', { service: 'hourly', mobile: '91234567', classId: 'van', hours: 5, date: day(3) });
    expect(next.body.booking).toMatchObject({ amount: 157.5, hours: 5 }); // 5 × 30 + 5% VAT
    expect(next.body.booking.ref).not.toBe(r.body.booking.ref);
    expect(next.body.booking.price).toMatchObject({ subtotal: 150, vat: 7.5, total: 157.5 });
    // the website checkout page can show it with the same price
    expect((await db.one('SELECT price FROM bookings WHERE ref = ?', [next.body.booking.ref])).price.lines[0]).toMatchObject({ key: 'hourly', qty: 5, unit: 30 });
  });
  test('new customer is created; invoice method → invoice pay status; manual amount wins', async () => {
    const r = await s('post', '/api/bookings', { service: 'city', name: 'Desk Caller', mobile: '+968 7111 2233', classId: 'business', date: day(4), amount: '99.5', method: 'invoice', type: 'corporate' });
    expect(r.body.booking).toMatchObject({ amount: 99.5, payStatus: 'invoice', label: 'city' }); // typed amount = total incl. VAT
    expect(r.body.booking.price).toMatchObject({ total: 99.5, subtotal: 94.762, vat: 4.738 });
    expect(r.body.booking.customerId).toMatch(/^u[a-z0-9]+[0-9a-f]{6}$/);
    expect(await db.one('SELECT name, type, source FROM customers WHERE id = ?', [r.body.booking.customerId])).toEqual({ name: 'Desk Caller', type: 'corporate', source: 'dashboard' });
  });
  test('rental: weekly price per day for 7+ days, confirmed straight away', async () => {
    const r = await s('post', '/api/bookings', { service: 'rental', mobile: '91234567', carId: 's580', days: 7, date: day(5) });
    expect(r.body.booking).toMatchObject({ status: 'confirmed', amount: 551.25, days: 7, vehicle: 'Mercedes-Benz S 580' }); // 7 × 75 + VAT
  });
  test.each([
    [{ service: 'transfer', mobile: '+968 7000 9999', date: day(3) }, 'Customer name and mobile are required'],
    [{ service: 'transfer', name: 'X', mobile: '123', date: day(3) }, 'Customer name and mobile are required'],
    [{ service: 'transfer', mobile: '91234567', date: 'not-a-date' }, 'Invalid date or time']
  ])('%j → 400', async (body, error) => {
    const r = await s('post', '/api/bookings', body);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe(error);
  });
});

describe('PATCH /api/bookings/:ref (status)', () => {
  test('cancel a paid booking → refunded, amount moved to refund', async () => {
    const r = await s('patch', '/api/bookings/TB-20488', { status: 'cancelled' });
    expect(r.body.booking).toMatchObject({ status: 'cancelled', amount: 0, refund: 25, payStatus: 'refunded' });
  });
  test('back to awaiting clears the driver and the step', async () => {
    const r = await s('patch', '/api/bookings/TB-20487', { status: 'awaiting' });
    expect(r.body.booking).toMatchObject({ status: 'awaiting', driverId: null, tripStep: null });
  });
  test('completing a trip frees the driver and the car', async () => {
    const r = await s('patch', '/api/bookings/TB-20481', { status: 'completed' });
    expect(Date.now() - Date.parse(r.body.booking.tripTimes.completed)).toBeLessThan(120e3); // finish time kept (payouts use it)
    expect(r.body.booking.tripTimes.on_board).toBeTruthy();
    expect((await db.one("SELECT status FROM drivers WHERE id = 'd1'")).status).toBe('available');
    expect((await db.one("SELECT status FROM cars WHERE id = 'c1'")).status).toBe('available');
  });
  test('the order of a trip: completed / cancelled are final, on the way and completed need a driver, a started trip keeps its driver', async () => {
    const err = async (ref, status) => { const r = await s('patch', '/api/bookings/' + ref, { status }); return [r.status, r.body.error]; };
    expect(await err('TB-20476', 'awaiting')).toEqual([409, 'This booking is already cancelled: it cannot be changed']);
    expect(await err('TB-20479', 'on_way')).toEqual([409, 'This booking is already completed: it cannot be changed']);
    expect(await err('TB-20486', 'on_way')).toEqual([409, 'Assign a driver first']);
    expect(await err('TB-20486', 'completed')).toEqual([409, 'Assign a driver first']);
    expect(await err('TB-20486', 'assigned')).toEqual([409, 'Assign a driver first']);
    // a rental needs no driver: it can be completed straight away (TB-20489 stays as it is: same status → no change)
    const same = await s('patch', '/api/bookings/TB-20489', { status: 'confirmed' });
    expect(same.body.booking.status).toBe('confirmed');
    expect((await row('TB-20486')).status).toBe('awaiting');
  });
  test('unknown status → 400, unknown booking → 404', async () => {
    expect((await s('patch', '/api/bookings/TB-20490', { status: 'teleported' })).body.error).toBe('Unknown status');
    const r = await s('patch', '/api/bookings/TB-NOPE', { status: 'completed' });
    expect([r.status, r.body.error]).toEqual([404, 'Booking not found']);
  });
});

describe('assign + auto-assign', () => {
  test('assign an available driver: booking assigned, vehicle from the car class', async () => {
    const r = await s('post', '/api/assign', { ref: 'TB-20486', driverId: 'd7' });
    expect(r.body.booking).toMatchObject({ status: 'assigned', driverId: 'd7', vehicle: 'E-Class' });
  });
  test('a later trip can go to an offline driver (it waits in their app); the driver can be removed again before the trip starts', async () => {
    const r = await s('post', '/api/assign', { ref: 'TB-20490', driverId: 'd6' }); // d6 is offline
    expect(r.status).toBe(200);
    expect(r.body.booking).toMatchObject({ status: 'assigned', driverId: 'd6' });
    const back = await s('patch', '/api/bookings/TB-20490', { status: 'awaiting' });
    expect(back.body.booking).toMatchObject({ status: 'awaiting', driverId: null, tripStep: null });
  });
  test('change the driver before the trip starts: the new driver starts fresh, the change is logged', async () => {
    await db.run("UPDATE bookings SET trip_step = 'accepted', trip_times = ? WHERE ref = 'TB-20486'", [JSON.stringify({ accepted: new Date().toISOString() })]);
    const r = await s('post', '/api/assign', { ref: 'TB-20486', driverId: 'd2' });
    expect(r.body.booking).toMatchObject({ status: 'assigned', driverId: 'd2', tripStep: null, tripTimes: {} });
    const log = await db.one("SELECT text FROM activity WHERE type = 'assign' ORDER BY id DESC LIMIT 1");
    expect(log.text).toBe('TB-20486: Majid Al Kharusi → Khalid Al Balushi');
    expect((await s('post', '/api/assign', { ref: 'TB-20486', driverId: 'd2' })).body.booking.driverId).toBe('d2'); // same driver: no change
    await s('post', '/api/assign', { ref: 'TB-20486', driverId: 'd7' }); // back to d7 for the next tests
  });
  test.each([
    ['unknown booking', { ref: 'TB-NOPE', driverId: 'd7' }, 404, 'Booking not found'],
    ['unknown driver', { ref: 'TB-20490', driverId: 'nope' }, 404, 'Driver not found'],
    ['nothing sent', {}, 404, 'Booking not found'],
    ['cancelled booking', { ref: 'TB-20476', driverId: 'd7' }, 409, 'This booking is already cancelled'],
    ['completed booking', { ref: 'TB-20479', driverId: 'd7' }, 409, 'This booking is already completed'],
    ['a rental has no driver', { ref: 'TB-20489', driverId: 'd7' }, 400, 'This booking does not need a driver']
  ])('%s → %i', async (_, body, status, error) => {
    const r = await s('post', '/api/assign', body);
    expect([r.status, r.body.error]).toEqual([status, error]);
  });
  test('trip already started (driver on the way / arrived) → 409, the driver stays', async () => {
    await db.run("UPDATE bookings SET trip_step = 'arrived' WHERE ref = 'TB-20484'");
    try {
      const r = await s('post', '/api/assign', { ref: 'TB-20484', driverId: 'd7' });
      expect([r.status, r.body.error]).toEqual([409, 'The trip has started: the driver cannot be changed now']);
      const u = await s('patch', '/api/bookings/TB-20484', { status: 'awaiting' });
      expect([u.status, u.body.error]).toEqual([409, 'The trip has started: the driver cannot be removed now']);
      expect((await row('TB-20484')).driver_id).toBe('d5');
    } finally { await db.run("UPDATE bookings SET trip_step = 'accepted' WHERE ref = 'TB-20484'"); }
  });
  test('a driver cannot get two trips at the same time, nor a trip after their licence ends', async () => {
    const t86 = await row('TB-20486'); // d7 has it
    const lic = (await db.one("SELECT licence_expiry FROM drivers WHERE id = 'd4'")).licence_expiry;
    await db.run('UPDATE bookings SET pickup_at = ? WHERE ref = ?', [new Date(new Date(t86.pickup_at).getTime() + 60 * 60e3), 'TB-20490']);
    try {
      const r = await s('post', '/api/assign', { ref: 'TB-20490', driverId: 'd7' });
      expect(r.status).toBe(409);
      expect(r.body.error).toMatch(/^Majid Al Kharusi already has TB-20486 at \d\d:\d\d on \d{4}-\d\d-\d\d$/);
      await db.run("UPDATE drivers SET licence_expiry = '2020-01-01' WHERE id = 'd4'");
      const l = await s('post', '/api/assign', { ref: 'TB-20490', driverId: 'd4' });
      expect([l.status, l.body.error]).toEqual([409, "Yousuf Al Amri's licence ends before this trip"]);
      expect((await row('TB-20490')).status).toBe('awaiting');
    } finally {
      await db.run("UPDATE drivers SET licence_expiry = ? WHERE id = 'd4'", [lic]);
      await db.run('UPDATE bookings SET pickup_at = ? WHERE ref = ?', [new Date(Date.now() + 3 * 3600e3), 'TB-20490']);
    }
  });
  test('auto-assign: waiting jobs go to online drivers, never two overlapping trips for one driver (class match first)', async () => {
    // TB-20490 (declined by d7 in the seed) is the first waiting job; d7 is free and drives the nearest matching car otherwise
    await db.run('UPDATE bookings SET pickup_at = ? WHERE ref = ?', [new Date(Date.now() + 10 * 60e3), 'TB-20490']);
    await db.run("UPDATE drivers SET status = 'available' WHERE id = 'd7'");
    const before = (await s('get', '/api/dispatch')).body.d;
    expect(before.drivers.map(d => d.id)).toContain('d7');
    const r = await s('post', '/api/auto-assign', {});
    expect(r.status).toBe(200);
    expect(r.body.assigned.length).toBeGreaterThan(0);
    expect(r.body.assigned.length).toBeLessThanOrEqual(Math.min(before.waiting.length, before.drivers.length));
    // the seed has d7 declining TB-20490 in the app: auto-assign never gives it back to d7
    const t90 = await row('TB-20490');
    expect(t90.driver_id).toBeTruthy();
    expect(t90.driver_id).not.toBe('d7');
    for (const a of r.body.assigned) expect((await row(a.ref)).status).toBe('assigned');
    // no driver ends up with two trips that overlap (2 h each, by-the-hour: their hours)
    const busy = await db.q("SELECT driver_id, pickup_at, hours FROM bookings WHERE status IN ('assigned', 'on_way') AND driver_id IS NOT NULL");
    const span = x => (Number(x.hours) > 0 ? Number(x.hours) : 2) * 3600e3;
    for (const x of busy) for (const y of busy) {
      if (x === y || x.driver_id !== y.driver_id) continue;
      const a0 = new Date(x.pickup_at).getTime(), b0 = new Date(y.pickup_at).getTime();
      expect(a0 < b0 + span(y) && b0 < a0 + span(x)).toBe(false);
    }
    // only online drivers were used
    const online = new Set(before.drivers.filter(d => d.status === 'available').map(d => d.name));
    for (const a of r.body.assigned) expect(online.has(a.driver)).toBe(true);
  });
});
