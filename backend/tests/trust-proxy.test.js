/** TRUST_PROXY unset (the default): X-Forwarded-For is ignored, so faking it cannot dodge the staff sign-in limit */
process.env.TRUST_PROXY = '';
const request = require('supertest');
const app = require('../server');
const db = require('../lib/db');
afterAll(() => db.close());

test('trust proxy is off by default', () => {
  expect(app.get('trust proxy')).toBe(false);
});
test('POST /api/auth/login: 8 wrong tries per IP even with a new X-Forwarded-For each time', async () => {
  for (let i = 0; i < 8; i++) {
    const r = await request(app).post('/api/auth/login').set('X-Forwarded-For', `198.51.100.${i + 1}`).send({ email: 'nobody@trust-proxy.test', password: 'x' });
    expect(r.status).toBe(401);
  }
  const r = await request(app).post('/api/auth/login').set('X-Forwarded-For', '203.0.113.9').send({ email: 'nobody@trust-proxy.test', password: 'x' });
  expect(r.status).toBe(429);
  expect(r.body.error).toBe('Too many attempts. Try again later.');
});
test('TRUST_PROXY=1 → one hop', async () => {
  process.env.TRUST_PROXY = '1';
  await jest.isolateModulesAsync(async () => {
    expect(require('../server').get('trust proxy')).toBe(1);
    await require('../lib/db').close();
  });
  process.env.TRUST_PROXY = '';
});
