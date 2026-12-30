/** Password hashing (scrypt) and signed tokens / session cookies — no extra packages. */
const crypto = require('crypto');

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) console.warn('[auth] SESSION_SECRET not set — sign-ins reset when the server restarts.');

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(String(pw), salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
/** "<id>.<expires>.<signature>" — id must not contain dots */
function makeToken(id, hours = 12) {
  const v = `${id}.${Date.now() + hours * 3600e3}`;
  return `${v}.${sign(v)}`;
}
function readToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const v = `${parts[0]}.${parts[1]}`;
  const sig = Buffer.from(parts[2]), good = Buffer.from(sign(v));
  if (sig.length !== good.length || !crypto.timingSafeEqual(sig, good)) return null;
  if (Date.now() > +parts[1]) return null;
  return parts[0];
}
function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=').map(x => { try { return decodeURIComponent(x); } catch { return x; } })).filter(p => p[0]));
}
module.exports = { hashPassword, checkPassword, makeToken, readToken, parseCookies };
