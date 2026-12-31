/** A booking made on the dashboard gets map points for its typed addresses (asked from the website backend) */
const http = require('http');
const { signIn, staff } = require('./helpers');
const app = require('../server');
const db = require('../lib/db');

let s, srv, asked = [];
const POINTS = { 'Muscat International Airport': { lat: 23.5933, lng: 58.2844 }, 'Al Bustan Palace': { lat: 23.5682, lng: 58.6085 } };
beforeAll(async () => {
  srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); asked.push(u.pathname + ' ' + u.searchParams.get('q'));
    const p = POINTS[u.searchParams.get('q')];
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(p ? { ok: true, found: true, ...p, address: 'x' } : { ok: true, found: false }));
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  process.env.PASSENGER_API_URL = `http://127.0.0.1:${srv.address().port}`;
  s = staff(app, await signIn(app));
});
afterAll(async () => { process.env.PASSENGER_API_URL = 'http://127.0.0.1:9'; await new Promise(ok => srv.close(ok)); await db.close(); });

const day = n => new Date(Date.now() + n * 864e5 + 4 * 3600e3).toISOString().slice(0, 10);

test('typed pickup and drop-off → points with a Google Maps link, looked up on the website backend', async () => {
  const r = await s('post', '/api/bookings', { service: 'transfer', classId: 'first', name: 'Geo Test', mobile: '+968 7111 2233', date: day(3), time: '10:00', pickup: 'Muscat International Airport', dropoff: 'Al Bustan Palace' });
  expect(r.status).toBe(200);
  const b = await db.one('SELECT pickup_geo, dropoff_geo FROM bookings WHERE ref = ?', [r.body.booking.ref]);
  expect(b).toEqual({
    pickup_geo: { lat: 23.5933, lng: 58.2844, url: 'https://www.google.com/maps?q=23.5933,58.2844' },
    dropoff_geo: { lat: 23.5682, lng: 58.6085, url: 'https://www.google.com/maps?q=23.5682,58.6085' }
  });
  expect(asked).toEqual(expect.arrayContaining(['/api/maps/geocode Muscat International Airport', '/api/maps/geocode Al Bustan Palace']));
  expect(r.body.booking.pickupGeo).toMatchObject({ lat: 23.5933 });
});

test('an address the maps do not know, or the website backend being down, still makes the booking (no point)', async () => {
  const r = await s('post', '/api/bookings', { service: 'hourly', classId: 'van', hours: 3, name: 'Geo Test', mobile: '+968 7111 2233', date: day(3), time: '15:00', pickup: 'Somewhere unknown 77' });
  expect(r.status).toBe(200);
  expect(await db.one('SELECT pickup_geo, dropoff_geo FROM bookings WHERE ref = ?', [r.body.booking.ref])).toEqual({ pickup_geo: null, dropoff_geo: null });
  process.env.PASSENGER_API_URL = 'http://127.0.0.1:9';
  const down = await s('post', '/api/bookings', { service: 'transfer', classId: 'first', name: 'Geo Test', mobile: '+968 7111 2233', date: day(3), time: '18:00', pickup: 'Grand Hyatt Muscat', dropoff: 'Mutrah Corniche' });
  expect(down.status).toBe(200);
  expect((await db.one('SELECT pickup_geo FROM bookings WHERE ref = ?', [down.body.booking.ref])).pickup_geo).toBeNull();
});
