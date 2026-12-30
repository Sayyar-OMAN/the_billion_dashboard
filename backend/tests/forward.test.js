/** The apps call the dashboard address: /api/rider/*, /api/public/* → passenger backend, /api/driver/* → driver backend */
const { request, signIn } = require('./helpers');
const { upstream } = require('./mocks');
const app = require('../server');
const db = require('../lib/db');

let pass, drv;
beforeAll(async () => {
  pass = await upstream('passenger'); drv = await upstream('driver');
  process.env.PASSENGER_API_URL = pass.url; process.env.DRIVER_API_URL = drv.url;
});
afterAll(async () => { await db.close(); await pass.close(); await drv.close(); });

test('rider POST: method, path, query, body bytes and Authorization pass through unchanged; staff cookie does not', async () => {
  const cookie = await signIn(app);
  const raw = '{"mobile":"+968 9123 4567","password":"Passenger#2026"}';
  const r = await request(app).post('/api/rider/login?x=1&y=%20').set('Content-Type', 'application/json').set('Authorization', 'Bearer rider-token')
    .set('Cookie', cookie).set('X-Forwarded-For', '203.0.113.9').send(raw);
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ name: 'passenger', method: 'POST', url: '/api/rider/login?x=1&y=%20', body: raw });
  expect(r.body.headers).toMatchObject({ 'content-type': 'application/json', authorization: 'Bearer rider-token', 'x-forwarded-for': '203.0.113.9' });
  expect(r.body.headers.cookie).toBeUndefined();
});
test('public GET and driver PATCH / DELETE go to the right backend; no staff session needed', async () => {
  const p = await request(app).get('/api/public/track/TB-ABC123');
  expect(p.body).toMatchObject({ name: 'passenger', method: 'GET', url: '/api/public/track/TB-ABC123' });
  expect(p.headers['access-control-allow-origin']).toBe('*');
  expect(p.headers['cache-control']).toBe('no-store');
  expect(p.headers['x-secret-upstream']).toBeUndefined();
  const d = await request(app).patch('/api/driver/status').set('Content-Type', 'application/json').send({ online: true });
  expect(d.body).toMatchObject({ name: 'driver', method: 'PATCH', url: '/api/driver/status', body: '{"online":true}' });
  const del = await request(app).delete('/api/rider/me').set('Content-Type', 'application/json').send({ password: 'x' });
  expect(del.body).toMatchObject({ name: 'passenger', method: 'DELETE', body: '{"password":"x"}' });
});
test('bodies the dashboard itself would refuse (invalid JSON, not JSON, > 50 kb) are passed on untouched', async () => {
  expect((await request(app).post('/api/driver/login').set('Content-Type', 'application/json').send('{bad')).body.body).toBe('{bad');
  expect((await request(app).post('/api/rider/forgot').set('Content-Type', 'text/plain').send('hi')).body.headers['content-type']).toBe('text/plain');
  const big = JSON.stringify({ image: 'data:image/png;base64,' + 'A'.repeat(2 * 1024 * 1024) });
  const r = await request(app).post('/api/driver/documents/licence').set('Content-Type', 'application/json').send(big);
  expect(r.status).toBe(200);
  expect(r.body.body.length).toBe(big.length);
});
test('upstream status and content type are kept (401 stays 401 for the app sign-out logic)', async () => {
  const r = await request(app).get('/api/rider/unauth/me');
  expect(r.status).toBe(401);
  expect(r.body.ok).toBe(false);
  const t = await request(app).get('/api/public/text');
  expect(t.headers['content-type']).toMatch(/text\/plain/);
  expect(t.text).toBe('plain passenger');
});
test('backend down → 502 JSON', async () => {
  await drv.close();
  const r = await request(app).get('/api/driver/me');
  expect(r.status).toBe(502);
  expect(r.body).toEqual({ ok: false, error: 'Service unavailable, please try again.' });
  drv = await upstream('driver');
});
