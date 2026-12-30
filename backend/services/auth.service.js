/**
 * Staff sign-in, sessions and password.
 * A session is "<user id>:<session version>". Signing out or changing the password bumps users.session_v,
 * which ends every earlier session of that user on the server side, not only in this browser.
 */
const db = require('../lib/db');
const auth = require('../lib/auth');
const trips = require('../lib/trips');

const sessionOf = u => `${u.id}:${Number(u.session_v) || 0}`;
const publicUser = u => u && { id: u.id, name: u.name, email: u.email, role: u.role };
const getUser = id => db.one('SELECT * FROM users WHERE id = ?', [id]);

/** verified token value ("<id>:<version>") → the user, or null when the session was ended */
async function staffFromToken(tok) {
  if (!tok) return null;
  const i = tok.lastIndexOf(':');
  const id = i < 0 ? tok : tok.slice(0, i), v = i < 0 ? 0 : Number(tok.slice(i + 1));
  const u = await getUser(id);
  return u && (Number(u.session_v) || 0) === v ? u : null;
}

async function endSessions(u) {
  try { await db.run('UPDATE users SET session_v = session_v + 1 WHERE id = ?', [u.id]); }
  catch (e) { console.warn('[auth] could not end the sessions (run npm run db:setup to add users.session_v):', e.message); }
}

// sign-in attempts per client IP: 8 wrong tries in 15 minutes → locked until they age out
const attempts = new Map();
/** → { user } or { status, error } */
async function login(ip, email, password) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter(x => now - x < 15 * 60e3);
  if (list.length >= 8) return { status: 429, error: 'Too many attempts. Try again later.' };
  const user = await db.one('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !auth.checkPassword(password, user.password)) {
    list.push(now); attempts.set(ip, list);
    return { status: 401, error: 'Wrong email or password.' };
  }
  attempts.delete(ip);
  return { user };
}

/** Settings → change password; ends the user's other sessions and returns the user with the new session version. */
async function changePassword(user, b) {
  const u = await getUser(user.id);
  if (!u || !auth.checkPassword(String(b.current || ''), u.password)) throw new Error('Your current password is not correct');
  const next = String(b.next || '');
  if (next.length < 10) throw new Error('Use at least 10 characters');
  if (next !== String(b.confirm || '')) throw new Error('The new passwords do not match');
  await db.run('UPDATE users SET password = ? WHERE id = ?', [auth.hashPassword(next), u.id]);
  await trips.log(db, 'settings', `${u.email}: password changed`);
  await endSessions(user);
  return getUser(user.id);
}

module.exports = { sessionOf, publicUser, staffFromToken, endSessions, login, changePassword };
