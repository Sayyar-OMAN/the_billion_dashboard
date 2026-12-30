/** Staff sign-in, session cookie, CSRF guard (JSON only), generic errors, CSV export */
const { request, ip, ADMIN, signIn, staff } = require('./helpers');
const app = require('../server');
const db = require('../lib/db');
const auth = require('../lib/auth');

afterAll(() => db.close());

describe('POST /api/auth/login', () => {
  test('admin signs in: HttpOnly SameSite=Strict cookie, public user only', async () => {
    const r = await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send(ADMIN);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, user: { id: 'admin', name: 'Admin', email: 'admin@thebillion.om', role: 'owner' } });
    const c = r.headers['set-cookie'][0];
    expect(c).toMatch(/^tb_session=admin:\d+\.\d+\.[\w-]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200$/);
  });
  test('email is case-insensitive; ops (staff role) can sign in', async () => {
    expect((await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send({ email: ' ADMIN@TheBillion.om ', password: ADMIN.password })).status).toBe(200);
    const r = await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send({ email: 'ops@thebillion.om', password: ADMIN.password });
    expect(r.body.user.role).toBe('staff');
  });
  test.each([[{ email: ADMIN.email, password: 'nope' }], [{ email: 'x@y.z', password: ADMIN.password }], [{}]])('wrong %j → 401', async body => {
    const r = await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send(body);
    expect(r.status).toBe(401);
    expect(r.body.error).toBe('Wrong email or password.');
    expect(r.headers['set-cookie']).toBeUndefined();
  });
  test('8 failures from one address → 429 (even with the right password)', async () => {
    const from = ip();
    for (let i = 0; i < 8; i++) await request(app).post('/api/auth/login').set('X-Forwarded-For', from).send({ email: ADMIN.email, password: 'x' });
    expect((await request(app).post('/api/auth/login').set('X-Forwarded-For', from).send(ADMIN)).status).toBe(429);
  });
});

describe('session', () => {
  test('me with the cookie; logout clears it AND ends the session on the server (a kept copy no longer works)', async () => {
    const cookie = await signIn(app, { email: 'ops@thebillion.om', password: ADMIN.password });
    const other = await signIn(app, { email: 'ops@thebillion.om', password: ADMIN.password }); // a second browser
    const admin = await signIn(app);
    expect((await staff(app, cookie)('get', '/api/auth/me')).body.user.email).toBe('ops@thebillion.om');
    const out = await request(app).post('/api/auth/logout').set('Cookie', cookie).set('Content-Type', 'application/json').send('{}');
    expect(out.status).toBe(200);
    expect(out.headers['set-cookie'][0]).toMatch(/^tb_session=; .*Max-Age=0/);
    expect((await staff(app, cookie)('get', '/api/auth/me')).status).toBe(401);
    expect((await staff(app, other)('get', '/api/bookings')).status).toBe(401);
    expect((await request(app).get('/export/payments.csv').set('Cookie', cookie)).status).toBe(302);
    expect((await staff(app, admin)('get', '/api/auth/me')).status).toBe(200); // other users are not affected
    const again = await signIn(app, { email: 'ops@thebillion.om', password: ADMIN.password });
    expect((await staff(app, again)('get', '/api/auth/me')).status).toBe(200);
    expect((await request(app).post('/api/auth/logout').set('Content-Type', 'application/json').send('{}')).status).toBe(200); // signed out already: fine
  });
  test.each([
    ['no cookie', null],
    ['garbage', 'tb_session=abc'],
    ['expired', `tb_session=${auth.makeToken('admin', -1)}`],
    ['unknown user', `tb_session=${auth.makeToken('ghost', 1)}`],
    ['rider token', `tb_session=${auth.makeToken('rid:u1', 1)}`],
    ['driver token', `tb_session=${auth.makeToken('drv:d7', 1)}`],
    ['tampered signature', `tb_session=admin.${Date.now() + 3600e3}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`]
  ])('%s → 401 on every staff endpoint', async (_, cookie) => {
    for (const [m, p] of [['get', '/api/auth/me'], ['get', '/api/bookings'], ['get', '/api/drivers'], ['put', '/api/pricing'], ['post', '/api/payouts'], ['get', '/api/drivers/d1/documents/licence/file']]) {
      const r = await staff(app, cookie)(m, p, {});
      expect([p, r.status]).toEqual([p, 401]);
    }
  });
  test('the bearer token of an app is not a staff session', async () => {
    const r = await request(app).get('/api/bookings').set('Authorization', 'Bearer ' + auth.makeToken('admin', 1));
    expect(r.status).toBe(401);
  });
});

describe('request guards', () => {
  let cookie;
  beforeAll(async () => { cookie = await signIn(app); });
  test('changes must be JSON (form posts from other sites are refused) → 415', async () => {
    const r = await request(app).post('/api/payouts').set('Cookie', cookie).set('Content-Type', 'application/x-www-form-urlencoded').send('a=1');
    expect(r.status).toBe(415);
    const t = await request(app).put('/api/pricing').set('Cookie', cookie).set('Content-Type', 'text/plain').send('{}');
    expect(t.status).toBe(415);
  });
  test('invalid JSON → 400', async () => {
    const r = await request(app).put('/api/pricing').set('Cookie', cookie).set('Content-Type', 'application/json').send('{"transfer": [');
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ ok: false, error: 'Invalid JSON' });
  });
  test('body over 50 kb (outside /api/cars) → 413', async () => {
    const r = await staff(app, cookie)('post', '/api/routes', { to: 'X', pad: 'x'.repeat(60 * 1024) });
    expect(r.status).toBe(413);
  });
  test('unknown API path → 404 JSON; non-API path without a frontend build → 503 text', async () => {
    expect((await staff(app, cookie)('get', '/api/nope')).status).toBe(404);
    const r = await request(app).get('/bookings');
    expect(r.status).toBe(503);
    expect(r.text).toMatch(/frontend is not built/);
  });
  test('security headers: CSP, frame-ancestors none', async () => {
    const r = await request(app).get('/api/health');
    expect(r.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
    expect(r.body).toEqual({ ok: true, service: 'dashboard', db: 'thebillion_test_staging' });
  });
});

describe('CSV export', () => {
  test('without a session → redirect to /login', async () => {
    const r = await request(app).get('/export/payments.csv');
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/login');
  });
  test('with a session → CSV (BOM, header row, Arabic labels with ?lang=ar)', async () => {
    const cookie = await signIn(app);
    const r = await request(app).get('/export/payments.csv').set('Cookie', cookie);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    expect(r.headers['content-disposition']).toMatch(/attachment; filename="thebillion-payments-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(r.text.charCodeAt(0)).toBe(0xfeff);
    expect(r.text).toMatch(/"Booking","Customer","Service","Method","Date","Payment","Amount \(OMR\)"/);
    expect(r.text).toMatch(/"TB-20481","A\. Al Harthy"/);
  });
});

test('API answers and CSV downloads are never cacheable by a CDN', async () => {
  const request = require('supertest');
  const app = require('../app');
  expect((await request(app).get('/api/health')).headers['cache-control']).toBe('private, no-store');
  expect((await request(app).get('/export/payments.csv')).headers['cache-control']).toBe('private, no-store');
});
