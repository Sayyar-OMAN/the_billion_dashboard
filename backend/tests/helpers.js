/** Shared test helpers (dashboard backend). */
const request = require('supertest');

let n = 0;
const ip = () => `10.${process.pid % 200}.${Math.floor(Math.random() * 200)}.${(n++ % 250) + 1}`;
const ADMIN = { email: 'admin@thebillion.om', password: 'TheBillion#2026' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

async function signIn(app, who = ADMIN) {
  const r = await request(app).post('/api/auth/login').set('X-Forwarded-For', ip()).send(who);
  if (r.status !== 200) throw new Error('staff login failed ' + JSON.stringify(r.body));
  return r.headers['set-cookie'][0].split(';')[0];
}
/** calls like the React app (api.js): JSON bodies, session cookie */
function staff(app, cookie) {
  return (method, path, body) => {
    const r = request(app)[method](path).set('Accept', 'application/json');
    if (cookie) r.set('Cookie', cookie);
    return method === 'get' ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(body || {}));
  };
}
module.exports = { request, ip, ADMIN, PNG, signIn, staff };
