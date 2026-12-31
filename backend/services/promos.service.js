/** Promotion codes. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const { txt, num, isDate, fail } = require('./input');

const getPromo = async code => rows.promo(await db.one('SELECT * FROM promos WHERE code = ?', [code]));
const cleanCode = v => txt(v, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');

async function promos() {
  const today = new Date().toISOString().slice(0, 10);
  const list = (await db.q('SELECT * FROM promos ORDER BY created_at DESC, code')).map(rows.promo)
    .map(p => ({ ...p, expired: !!p.expires && p.expires < today, full: p.maxUses > 0 && p.used >= p.maxUses }))
    .map(p => ({ ...p, state: !p.live ? 'paused' : p.expired ? 'expired' : p.full ? 'full' : 'active' }));
  return { list, kpi: { total: list.length, active: list.filter(p => p.state === 'active').length, redeemed: list.reduce((t, p) => t + p.used, 0) } };
}

/** form fields (the same checks for add and edit); live = null when it is not sent on purpose */
function promoFields(b) {
  const kind = b.kind === 'fixed' ? 'fixed' : 'percent';
  const value = num(b.value, 0.001); if (kind === 'percent' && value > 100) throw new Error('Percent must be 100 or less');
  const appliesTo = ['all', 'transfer', 'hourly', 'city', 'rental', 'airport'].includes(b.appliesTo) ? b.appliesTo : 'all';
  const expires = isDate(b.expires) ? b.expires : null;
  const live = typeof b.live === 'boolean' ? (b.live ? 1 : 0) : null;
  return { kind, value, appliesTo, maxUses: Math.round(num(b.maxUses || 0)), expires, live, note: txt(b.note, 60) };
}

async function savePromo(b) {
  const code = cleanCode(b.code);
  if (code.length < 3) throw new Error('Code must be at least 3 letters or numbers');
  const f = promoFields(b);
  await db.run(`INSERT INTO promos (code, kind, value, applies_to, max_uses, used, expires, live, note) VALUES (?, ?, ?, ?, ?, 0, ?, COALESCE(?, 1), ?)
    ON DUPLICATE KEY UPDATE kind = VALUES(kind), value = VALUES(value), applies_to = VALUES(applies_to), max_uses = VALUES(max_uses), expires = VALUES(expires), live = COALESCE(?, live), note = VALUES(note)`,
  // A paused code stays paused when it is saved again, unless live is sent on purpose.
  [code, f.kind, f.value, f.appliesTo, f.maxUses, f.expires, f.live, f.note, f.live]);
  return { promo: await getPromo(code) };
}

/** bookings whose price has this code (the website / app write it to bookings.price.promo.code) */
const bookingsWith = async code => Number((await db.one(
  "SELECT COUNT(*) AS n FROM bookings WHERE JSON_UNQUOTE(JSON_EXTRACT(price, '$.promo.code')) = ?", [code])).n);

/** how often a code was used: the counter, or the bookings that carry it if that is more */
async function uses(code, used) { return Math.max(Number(used) || 0, await bookingsWith(code)); }

/**
 * Edit a code. b.code = a new name for it, allowed only while the code was never used
 * (bookings and invoices show the code they were made with). live stays as it is unless sent.
 */
async function updatePromo(code, b) {
  const ex = await db.one('SELECT code, used FROM promos WHERE code = ?', [code]);
  if (!ex) throw new Error('Code not found');
  const next = b.code === undefined || b.code === '' ? ex.code : cleanCode(b.code);
  if (next.length < 3) throw new Error('Code must be at least 3 letters or numbers');
  const f = promoFields(b);
  const rename = next !== ex.code;
  if (rename) {
    if (await uses(ex.code, ex.used)) throw fail('This code has already been used, so it cannot be renamed. Add a new code instead.', 409);
    if (await db.one('SELECT code FROM promos WHERE code = ?', [next])) throw fail('This code already exists', 409);
  }
  // "used = 0" again in the UPDATE: a booking may take the code between the check and the rename
  const r = await db.run(`UPDATE promos SET code = ?, kind = ?, value = ?, applies_to = ?, max_uses = ?, expires = ?, live = COALESCE(?, live), note = ?
    WHERE code = ?${rename ? ' AND used = 0' : ''}`, [next, f.kind, f.value, f.appliesTo, f.maxUses, f.expires, f.live, f.note, ex.code]);
  if (!r.affectedRows) throw fail('This code has already been used, so it cannot be renamed. Add a new code instead.', 409);
  return { promo: await getPromo(next) };
}

async function togglePromo(code, live) {
  const r = await db.run('UPDATE promos SET live = ? WHERE code = ?', [live ? 1 : 0, code]);
  if (!r.affectedRows) throw new Error('Code not found');
  return { promo: await getPromo(code) };
}

/** Only a code that was never used can be deleted; a used one is paused instead (so history and invoices stay right). */
async function deletePromo(code) {
  const ex = await db.one('SELECT code, used FROM promos WHERE code = ?', [code]);
  if (!ex) throw new Error('Code not found');
  const n = await uses(ex.code, ex.used);
  const refuse = k => fail(`This code has been used ${k} time${k === 1 ? '' : 's'}, so it cannot be deleted. Pause it instead.`, 409);
  if (n) throw refuse(n);
  const r = await db.run('DELETE FROM promos WHERE code = ? AND used = 0', [ex.code]);
  if (!r.affectedRows) { // a booking took the code just now
    const now = await db.one('SELECT used FROM promos WHERE code = ?', [ex.code]);
    throw now ? refuse(Number(now.used) || 1) : new Error('Code not found');
  }
  return { deleted: ex.code };
}

module.exports = { promos, savePromo, updatePromo, togglePromo, deletePromo };
