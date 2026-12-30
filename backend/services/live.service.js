/** Polling: new website bookings since a time, menu badges (bookings awaiting a driver, open messages). */
const db = require('../lib/db');
const { awaitingCount } = require('./common.service');

async function live(since) {
  const fresh = since ? (await db.q("SELECT ref FROM bookings WHERE source = 'website' AND created_at > ? ORDER BY created_at", [new Date(since)])).map(r => r.ref) : [];
  return { now: new Date().toISOString(), fresh, awaiting: await awaitingCount() };
}

async function badges() {
  const [m, dispatch] = await Promise.all([db.one('SELECT COUNT(*) n FROM messages WHERE done = 0'), awaitingCount()]);
  return { dispatch, messages: m.n };
}

module.exports = { live, badges };
