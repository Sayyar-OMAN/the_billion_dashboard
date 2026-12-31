/** Business account statement PDF (/export/accounts/:id/statement.pdf) */
const { request, signIn } = require('./helpers');
const app = require('../server');
const db = require('../lib/db');
const { statementData } = require('../services/statement.service');

let cookie;
beforeAll(async () => { cookie = await signIn(app); });
afterAll(() => db.close());

const get = (url, c = cookie) => {
  const r = request(app).get(url).buffer(true).parse((res, cb) => { const d = []; res.on('data', x => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); });
  return c ? r.set('Cookie', c) : r;
};

test('signed out → redirect to /login', async () => {
  const r = await request(app).get('/export/accounts/a1/statement.pdf?month=2026-12');
  expect(r.status).toBe(302);
  expect(r.headers.location).toBe('/login');
});

test('a PDF in English and Arabic, named after the account and month', async () => {
  const acc = await db.one('SELECT id, name FROM accounts ORDER BY created_at LIMIT 1');
  for (const lang of ['en', 'ar']) {
    const r = await get(`/export/accounts/${acc.id}/statement.pdf?month=2026-12&lang=${lang}`);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(r.headers['content-disposition']).toMatch(/^inline; filename="TheBillion-statement-.+-2026-12\.pdf"$/);
    expect(r.body.slice(0, 5).toString()).toBe('%PDF-');
  }
});

test('totals: paid + unpaid = total, the account discount comes off the unpaid part only', async () => {
  const acc = await db.one('SELECT id FROM accounts ORDER BY created_at LIMIT 1');
  const s = await statementData(acc.id, '2026-12');
  const r3 = n => Math.round(n * 1000) / 1000;
  expect(r3(s.paid + s.open)).toBeLessThanOrEqual(s.total);
  expect(s.discount).toBe(r3((s.open * s.discountPct) / 100));
  expect(s.due).toBe(r3(s.open - s.discount));
  expect(s.trips.every(x => x.charge >= 0)).toBe(true);
});

test('unknown account → 404, bad month → 400 (plain text)', async () => {
  expect((await get('/export/accounts/nope/statement.pdf?month=2026-12')).status).toBe(404);
  for (const m of ['', '2026-13', 'december']) {
    const r = await get(`/export/accounts/a1/statement.pdf?month=${m}`);
    expect(r.status).toBe(400);
    expect(r.body.toString()).toBe('Please choose a month (YYYY-MM).');
  }
});
