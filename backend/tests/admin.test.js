/** Pricing (the "prices do not save" report), payouts, customers, messages, settings, routes, promotion codes, accounts */
const { request, ip, ADMIN, signIn, staff } = require('./helpers');
const app = require('../server');
const db = require('../lib/db');

let s, cookie;
beforeAll(async () => { cookie = await signIn(app); s = staff(app, cookie); });
afterAll(() => db.close());

describe('PUT /api/pricing', () => {
  const page = async () => (await s('get', '/api/pricing')).body.pricing;
  let original;
  beforeAll(async () => { original = await page(); });
  afterAll(async () => { expect((await s('put', '/api/pricing', form(original))).status).toBe(200); }); // leave the seed prices for the other files
  // exactly what pages/Pricing.jsx sends: every row, numbers as strings with 3 decimals, live as booleans
  const form = p => ({
    transfer: p.transfer.map(c => ({ id: c.id, airport: c.airport.toFixed(3), hourly: c.hourly.toFixed(3), perKm: c.perKm.toFixed(3), freeWait: String(c.freeWait) })),
    rental: p.rental.map(c => ({ id: c.id, perDay: c.perDay.toFixed(3), week: c.week.toFixed(3), deposit: String(c.deposit) })),
    airport: p.airport.map(a => ({ id: a.id, price: a.price.toFixed(3), live: !!a.live }))
  });

  test('the React page form saves: new values come back in the answer and in the database', async () => {
    const f = form(await page());
    f.transfer.find(x => x.id === 'first').airport = '34.500';
    f.transfer.find(x => x.id === 'business').freeWait = '45';
    f.rental.find(x => x.id === 's580').week = '70.250';
    f.airport.find(x => x.id === 'land-leave').live = true;
    const r = await s('put', '/api/pricing', f);
    expect(r.status).toBe(200);
    expect(r.body.pricing.transfer.find(x => x.id === 'first').airport).toBe(34.5);
    expect(r.body.pricing.transfer.find(x => x.id === 'business').freeWait).toBe(45);
    expect(r.body.pricing.rental.find(x => x.id === 's580').week).toBe(70.25);
    expect(r.body.pricing.airport.find(x => x.id === 'land-leave').live).toBe(true);
    expect(await db.one("SELECT one_way FROM transfer_classes WHERE id = 'first'")).toEqual({ one_way: 34.5 });
    expect((await page()).transfer.find(x => x.id === 'first').airport).toBe(34.5);
    const log = await db.one("SELECT text FROM activity WHERE type = 'pricing' ORDER BY id DESC LIMIT 1");
    expect(log.text).toBe('Prices updated');
  });
  test('numbers (not strings) work too and are rounded to 3 decimals', async () => {
    const r = await s('put', '/api/pricing', { transfer: [{ id: 'van', hourly: 31.23456 }] });
    expect(r.body.pricing.transfer.find(x => x.id === 'van').hourly).toBe(31.235);
  });
  test('a field that is not sent keeps its stored value; live changes only with a boolean', async () => {
    const before = await page();
    const r = await s('put', '/api/pricing', { transfer: [{ id: 'business', hourly: '23' }], airport: [{ id: 'fast-track', price: '16' }, { id: 'lounges', live: 'no' }] });
    expect(r.status).toBe(200);
    const b = r.body.pricing.transfer.find(x => x.id === 'business'), b0 = before.transfer.find(x => x.id === 'business');
    expect(b).toEqual({ ...b0, hourly: 23 });
    expect(r.body.pricing.airport.find(x => x.id === 'fast-track')).toMatchObject({ price: 16, live: true });
    expect(r.body.pricing.airport.find(x => x.id === 'lounges')).toEqual(before.airport.find(x => x.id === 'lounges'));
    const off = await s('put', '/api/pricing', { airport: [{ id: 'lounges', live: false }] });
    expect(off.body.pricing.airport.find(x => x.id === 'lounges')).toMatchObject({ live: false, price: 25 });
    await s('put', '/api/pricing', { airport: [{ id: 'lounges', live: true }] });
  });
  test.each([
    ['empty cell', { transfer: [{ id: 'first', airport: '' }] }, 'Transfer "first": airport must be a number from 0 to 9999999.999'],
    ['blank cell', { rental: [{ id: 's580', perDay: '   ' }] }, 'Rental "s580": perDay must be a number from 0 to 9999999.999'],
    ['text', { transfer: [{ id: 'first', hourly: 'abc' }] }, 'Transfer "first": hourly must be a number from 0 to 9999999.999'],
    ['negative', { airport: [{ id: 'fast-track', price: '-1' }] }, 'Airport service "fast-track": price must be a number from 0 to 9999999.999'],
    ['null', { transfer: [{ id: 'first', perKm: null }] }, 'Transfer "first": perKm must be a number from 0 to 9999999.999'],
    ['boolean', { transfer: [{ id: 'first', perKm: true }] }, 'Transfer "first": perKm must be a number from 0 to 9999999.999'],
    ['too big for the column', { transfer: [{ id: 'first', freeWait: '40000' }] }, 'Transfer "first": freeWait must be a number from 0 to 32767'],
    ['unknown row', { transfer: [{ id: 'limo', airport: '10' }] }, 'Transfer "limo" not found'],
    ['not a list', { rental: { id: 's580' } }, 'Rental prices must be a list']
  ])('%s → 400 naming the field, nothing saved', async (_, body, error) => {
    const before = await page();
    // a valid change in the same request must be rolled back too
    const r = await s('put', '/api/pricing', { ...body, airport: body.airport || [{ id: 'assistance', price: '99' }] });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe(error);
    expect(await page()).toEqual(before);
  });
  test('empty request changes nothing', async () => {
    const before = await page();
    expect((await s('put', '/api/pricing', {})).body.pricing).toEqual(before);
  });
});

describe('payouts', () => {
  test('record what is due, then "Nothing is due"; drivers see the new payout date', async () => {
    const due = (await s('get', '/api/payments')).body.p.kpi.dueDrivers;
    expect(due).toBeGreaterThan(0);
    const r = await s('post', '/api/payouts', {});
    expect(r.body).toEqual({ ok: true, amount: due });
    const p = await db.one('SELECT amount, by_user FROM payouts ORDER BY id DESC LIMIT 1');
    expect(p).toEqual({ amount: due, by_user: ADMIN.email });
    expect((await s('get', '/api/payments')).body.p.kpi.dueDrivers).toBe(0);
    const again = await s('post', '/api/payouts', {});
    expect([again.status, again.body.error]).toEqual([400, 'Nothing is due']);
  });
});

describe('customers', () => {
  test('verify an app account; closed / unknown → 400', async () => {
    expect((await s('post', '/api/customers/u4/verify', {})).body).toEqual({ ok: true });
    expect((await db.one("SELECT verified FROM customers WHERE id = 'u4'")).verified).toBe(1);
    expect((await s('post', '/api/customers/nope/verify', {})).body.error).toBe('Customer not found');
  });
  test('temporary password (8+): customer can sign in with it', async () => {
    expect((await s('post', '/api/customers/u2/password', { password: 'short' })).body.error).toBe('Use at least 8 characters');
    expect((await s('post', '/api/customers/u2/password', { password: 'Temp#Pass2026' })).body).toEqual({ ok: true });
    const c = await db.one("SELECT password, verified, app_since FROM customers WHERE id = 'u2'");
    expect(c.password).toMatch(/^[0-9a-f]{32}:/);
    expect(c.verified).toBe(1);
    expect(c.app_since).not.toBeNull();
  });
});

describe('messages', () => {
  test('mark handled / open again; unknown → 400', async () => {
    let r = await s('patch', '/api/messages/m1', { done: true });
    expect(r.body.message).toMatchObject({ id: 'm1', done: true });
    r = await s('patch', '/api/messages/m1', { done: false });
    expect(r.body.message.done).toBe(false);
    expect((await s('patch', '/api/messages/nope', { done: true })).body.error).toBe('Message not found');
  });
});

describe('settings password', () => {
  test('validation, then change: other sessions end, this one gets a fresh cookie', async () => {
    const who = { email: 'ops@thebillion.om', password: ADMIN.password };
    const c1 = await signIn(app, who), c2 = await signIn(app, who);
    const s1 = staff(app, c1);
    expect((await s1('post', '/api/settings/password', { current: 'x', next: 'LongEnough#1', confirm: 'LongEnough#1' })).body.error).toBe('Your current password is not correct');
    expect((await s1('post', '/api/settings/password', { current: who.password, next: 'short', confirm: 'short' })).body.error).toBe('Use at least 10 characters');
    expect((await s1('post', '/api/settings/password', { current: who.password, next: 'LongEnough#1', confirm: 'Other#123456' })).body.error).toBe('The new passwords do not match');
    const r = await s1('post', '/api/settings/password', { current: who.password, next: 'LongEnough#1', confirm: 'LongEnough#1' });
    expect(r.status).toBe(200);
    const fresh = r.headers['set-cookie'][0].split(';')[0];
    expect((await staff(app, fresh)('get', '/api/auth/me')).status).toBe(200);
    expect((await staff(app, c2)('get', '/api/auth/me')).status).toBe(401);
    expect((await staff(app, c1)('get', '/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send(who)).status).toBe(401);
    expect((await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send({ ...who, password: 'LongEnough#1' })).status).toBe(200);
    // put the demo password back
    expect((await staff(app, fresh)('post', '/api/settings/password', { current: 'LongEnough#1', next: who.password, confirm: who.password })).status).toBe(200);
  });
});

describe('routes', () => {
  let id;
  test('add (prices per class), edit, pause; validation', async () => {
    const r = await s('post', '/api/routes', { to: 'Ibri', km: 280, hours: 3, business: 130, first: 200, van: 170 });
    id = r.body.route.id;
    expect(r.body.route).toMatchObject({ from: 'Muscat', to: 'Ibri', km: 280, hours: 3, live: true, prices: { business: 130, first: 200, van: 170 } });
    expect(id).toMatch(/^r[a-z0-9]+[0-9a-f]{6}$/);
    const e = await s('post', '/api/routes', { id, from: 'Muscat', to: 'Ibri', km: 281, business: 131, first: 201, van: 171 });
    expect(e.body.route).toMatchObject({ id, km: 281 });
    expect((await s('patch', `/api/routes/${id}`, { live: false })).body.route.live).toBe(false);
    expect((await s('patch', '/api/routes/nope', { live: true })).body.error).toBe('Route not found');
    expect((await s('post', '/api/routes', { km: 10 })).body.error).toBe('Destination is required');
    expect((await s('post', '/api/routes', { to: 'X', km: 0 })).body.error).toBe('Please enter a valid number');
    expect((await s('post', '/api/routes', { to: 'X', km: 10, business: -1 })).body.error).toBe('Please enter a valid number');
  });
});

describe('promotion codes', () => {
  test('create (code cleaned to A-Z0-9), update, pause; validation', async () => {
    const r = await s('post', '/api/promos', { code: 'summer-26!', kind: 'percent', value: 15, appliesTo: 'airport', maxUses: 50, expires: '2027-09-30', note: 'Summer' });
    expect(r.body.promo).toMatchObject({ code: 'SUMMER26', kind: 'percent', value: 15, appliesTo: 'airport', maxUses: 50, used: 0, expires: '2027-09-30', live: true });
    expect((await s('post', '/api/promos', { code: 'SUMMER26', kind: 'fixed', value: 4 })).body.promo).toMatchObject({ kind: 'fixed', value: 4, appliesTo: 'all' });
    expect((await s('patch', '/api/promos/SUMMER26', { live: false })).body.promo.live).toBe(false);
    // saving a paused code again keeps it paused; live: true sent on purpose turns it back on
    expect((await s('post', '/api/promos', { code: 'SUMMER26', kind: 'fixed', value: 5 })).body.promo).toMatchObject({ value: 5, live: false });
    expect((await s('post', '/api/promos', { code: 'SUMMER26', kind: 'fixed', value: 5, live: true })).body.promo.live).toBe(true);
    expect((await s('patch', '/api/promos/NOPE', { live: true })).body.error).toBe('Code not found');
    expect((await s('post', '/api/promos', { code: 'ab', value: 5 })).body.error).toBe('Code must be at least 3 letters or numbers');
    expect((await s('post', '/api/promos', { code: 'ABC', value: 0 })).body.error).toBe('Please enter a valid number');
    expect((await s('post', '/api/promos', { code: 'ABC', kind: 'percent', value: 120 })).body.error).toBe('Percent must be 100 or less');
  });
});

describe('business accounts', () => {
  test('create (corporate customer), pause / activate; validation', async () => {
    const r = await s('post', '/api/accounts', { name: 'Test Corp LLC', contact: '+968 2400 1234', email: 'ap@testcorp.om', billing: 'per_trip', creditLimit: 1000, discount: 7.5, booker: 'Desk' });
    const a = r.body.account;
    expect(a).toMatchObject({ name: 'Test Corp LLC', billing: 'per_trip', creditLimit: 1000, discount: 7.5, status: 'active', bookers: [{ name: 'Desk', mobile: '+968 2400 1234' }] });
    expect((await db.one('SELECT type FROM customers WHERE id = ?', [a.customerId])).type).toBe('corporate');
    expect((await s('patch', `/api/accounts/${a.id}`, { live: false })).body.account.status).toBe('paused');
    expect((await s('patch', `/api/accounts/${a.id}`, { live: true })).body.account.status).toBe('active');
    expect((await s('patch', '/api/accounts/nope', { live: true })).body.error).toBe('Account not found');
    expect((await s('post', '/api/accounts', { contact: '+968 2400 1234' })).body.error).toBe('Company name is required');
    expect((await s('post', '/api/accounts', { name: 'X', contact: 'abc' })).body.error).toBe('Please enter a valid mobile');
  });
});
