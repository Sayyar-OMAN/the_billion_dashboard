/** Business (corporate) accounts: monthly spend, unbilled amount, credit use. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const { r3, key8, newId } = require('../lib/util');
const { txt, num, fail } = require('./input');

async function accounts() {
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const accs = (await db.q('SELECT * FROM accounts ORDER BY created_at DESC')).map(rows.account);
  const bks = accs.length ? await db.q("SELECT customer_id, pickup_at, amount, pay_status FROM bookings WHERE status <> 'cancelled' AND customer_id IN (?)", [accs.map(a => a.customerId)]) : [];
  const list = accs.map(a => {
    const mine = bks.filter(b => b.customer_id === a.customerId);
    const month = mine.filter(b => new Date(b.pickup_at) >= monthStart);
    const unbilled = r3(month.filter(b => b.pay_status !== 'paid').reduce((t, b) => t + Number(b.amount || 0), 0));
    return { ...a, trips: mine.length, monthSpend: r3(month.reduce((t, b) => t + Number(b.amount || 0), 0)), unbilled, usage: a.creditLimit ? Math.min(100, Math.round((unbilled / a.creditLimit) * 100)) : 0 };
  });
  return { list, kpi: { accounts: list.length, active: list.filter(a => a.status === 'active').length, month: r3(list.reduce((t, a) => t + a.monthSpend, 0)), unbilled: r3(list.reduce((t, a) => t + a.unbilled, 0)) } };
}

/** form fields (the same checks for add and edit) */
function accountFields(b) {
  const name = txt(b.name, 80); if (!name) throw new Error('Company name is required');
  const contact = txt(b.contact, 20); if (!/^\+?[0-9 ]{8,16}$/.test(contact)) throw new Error('Please enter a valid mobile');
  const discount = num(b.discount || 0); if (discount > 100) throw new Error('Discount must be 100 or less');
  return { name, contact, email: txt(b.email, 120), billing: b.billing === 'per_trip' ? 'per_trip' : 'monthly', creditLimit: num(b.creditLimit || 0), discount };
}

async function saveAccount(b) {
  const f = accountFields(b);
  const { name, contact } = f;
  return db.tx(async c => {
    let cust = await c.one('SELECT id FROM customers WHERE LOWER(name) = LOWER(?) AND closed_at IS NULL LIMIT 1', [name]);
    if (!cust) {
      cust = { id: newId('u') };
      await c.run("INSERT INTO customers (id, name, mobile, mobile_key, type, lang, source) VALUES (?, ?, ?, ?, 'corporate', 'en', 'dashboard')", [cust.id, name, contact, key8(contact)]);
    } else await c.run("UPDATE customers SET type = 'corporate' WHERE id = ?", [cust.id]);
    const id = newId('a');
    await c.run('INSERT INTO accounts (id, customer_id, name, contact, email, billing, credit_limit, discount, bookers, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      id, cust.id, name, contact, f.email, f.billing, f.creditLimit, f.discount,
      JSON.stringify(txt(b.booker) ? [{ name: txt(b.booker), mobile: contact }] : []), 'active'
    ]);
    return { account: rows.account(await c.one('SELECT * FROM accounts WHERE id = ?', [id])) };
  });
}

/**
 * bookers from the edit form: "Name, Name" (or [{ name, mobile }]); a name that was there already keeps its mobile,
 * a new one gets the account's contact number
 */
function bookerList(v, old, contact) {
  const list = Array.isArray(v) ? v : String(v ?? '').split(',').map(name => ({ name }));
  const seen = new Set();
  return list.map(x => ({ name: txt(x && x.name), mobile: txt(x && x.mobile, 30) }))
    .filter(x => x.name && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase()))
    .slice(0, 20)
    .map(x => ({ name: x.name, mobile: x.mobile || (old.find(o => String(o.name || '').toLowerCase() === x.name.toLowerCase()) || {}).mobile || contact }));
}

/** Edit an account (not its status: that is PATCH). The company's customer record gets the new name too. */
async function updateAccount(id, b) {
  const f = accountFields(b);
  return db.tx(async c => {
    const ex = await c.one('SELECT * FROM accounts WHERE id = ? FOR UPDATE', [id]);
    if (!ex) throw new Error('Account not found');
    const old = rows.account(ex).bookers;
    const bookers = b.bookers === undefined && b.booker === undefined ? old : bookerList(b.bookers ?? b.booker, old, f.contact);
    await c.run('UPDATE accounts SET name = ?, contact = ?, email = ?, billing = ?, credit_limit = ?, discount = ?, bookers = ? WHERE id = ?',
      [f.name, f.contact, f.email, f.billing, f.creditLimit, f.discount, JSON.stringify(bookers), id]);
    if (f.name !== ex.name) await c.run('UPDATE customers SET name = ? WHERE id = ?', [f.name, ex.customer_id]);
    return { account: rows.account(await c.one('SELECT * FROM accounts WHERE id = ?', [id])) };
  });
}

async function setStatus(id, status) {
  const r = await db.run('UPDATE accounts SET status = ? WHERE id = ?', [status === 'paused' ? 'paused' : 'active', id]);
  if (!r.affectedRows) throw new Error('Account not found');
  return { account: rows.account(await db.one('SELECT * FROM accounts WHERE id = ?', [id])) };
}

/**
 * Only an account without bookings can be deleted: its trips, statements and invoices need it, so one with bookings
 * (cancelled ones too) is paused instead. The company's customer record stays (other records may point at it).
 */
async function deleteAccount(id) {
  return db.tx(async c => {
    const ex = await c.one('SELECT id, customer_id FROM accounts WHERE id = ? FOR UPDATE', [id]);
    if (!ex) throw new Error('Account not found');
    const n = Number((await c.one('SELECT COUNT(*) AS n FROM bookings WHERE customer_id = ?', [ex.customer_id])).n);
    if (n) throw fail(`This account has ${n} booking${n === 1 ? '' : 's'}, so it cannot be deleted. Pause it instead.`, 409);
    await c.run('DELETE FROM accounts WHERE id = ?', [id]);
    return { deleted: id };
  });
}

module.exports = { accounts, saveAccount, updateAccount, setStatus, deleteAccount };
