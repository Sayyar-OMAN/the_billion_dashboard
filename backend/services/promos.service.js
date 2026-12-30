/** Promotion codes. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const { txt, num, isDate } = require('./input');

const getPromo = async code => rows.promo(await db.one('SELECT * FROM promos WHERE code = ?', [code]));

async function promos() {
  const today = new Date().toISOString().slice(0, 10);
  const list = (await db.q('SELECT * FROM promos ORDER BY created_at DESC, code')).map(rows.promo)
    .map(p => ({ ...p, expired: !!p.expires && p.expires < today, full: p.maxUses > 0 && p.used >= p.maxUses }))
    .map(p => ({ ...p, state: !p.live ? 'paused' : p.expired ? 'expired' : p.full ? 'full' : 'active' }));
  return { list, kpi: { total: list.length, active: list.filter(p => p.state === 'active').length, redeemed: list.reduce((t, p) => t + p.used, 0) } };
}

async function savePromo(b) {
  const code = txt(b.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 3) throw new Error('Code must be at least 3 letters or numbers');
  const kind = b.kind === 'fixed' ? 'fixed' : 'percent';
  const value = num(b.value, 0.001); if (kind === 'percent' && value > 100) throw new Error('Percent must be 100 or less');
  const appliesTo = ['all', 'transfer', 'hourly', 'city', 'rental', 'airport'].includes(b.appliesTo) ? b.appliesTo : 'all';
  const expires = isDate(b.expires) ? b.expires : null;
  const live = typeof b.live === 'boolean' ? (b.live ? 1 : 0) : null;
  await db.run(`INSERT INTO promos (code, kind, value, applies_to, max_uses, used, expires, live, note) VALUES (?, ?, ?, ?, ?, 0, ?, COALESCE(?, 1), ?)
    ON DUPLICATE KEY UPDATE kind = VALUES(kind), value = VALUES(value), applies_to = VALUES(applies_to), max_uses = VALUES(max_uses), expires = VALUES(expires), live = COALESCE(?, live), note = VALUES(note)`,
  // A paused code stays paused when it is saved again, unless live is sent on purpose.
  [code, kind, value, appliesTo, Math.round(num(b.maxUses || 0)), expires, live, txt(b.note, 60), live]);
  return { promo: await getPromo(code) };
}

async function togglePromo(code, live) {
  const r = await db.run('UPDATE promos SET live = ? WHERE code = ?', [live ? 1 : 0, code]);
  if (!r.affectedRows) throw new Error('Code not found');
  return { promo: await getPromo(code) };
}

module.exports = { promos, savePromo, togglePromo };
