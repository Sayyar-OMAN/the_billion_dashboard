/** Business (corporate) accounts: monthly spend, unbilled amount, credit use. */
const db = require('../lib/db');
const rows = require('../lib/rows');
const { r3, key8, newId } = require('../lib/util');
const { txt, num } = require('./input');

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

async function saveAccount(b) {
  const name = txt(b.name, 80); if (!name) throw new Error('Company name is required');
  const contact = txt(b.contact, 20); if (!/^\+?[0-9 ]{8,16}$/.test(contact)) throw new Error('Please enter a valid mobile');
  return db.tx(async c => {
    let cust = await c.one('SELECT id FROM customers WHERE LOWER(name) = LOWER(?) AND closed_at IS NULL LIMIT 1', [name]);
    if (!cust) {
      cust = { id: newId('u') };
      await c.run("INSERT INTO customers (id, name, mobile, mobile_key, type, lang, source) VALUES (?, ?, ?, ?, 'corporate', 'en', 'dashboard')", [cust.id, name, contact, key8(contact)]);
    } else await c.run("UPDATE customers SET type = 'corporate' WHERE id = ?", [cust.id]);
    const id = newId('a');
    await c.run('INSERT INTO accounts (id, customer_id, name, contact, email, billing, credit_limit, discount, bookers, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      id, cust.id, name, contact, txt(b.email, 120), b.billing === 'per_trip' ? 'per_trip' : 'monthly', num(b.creditLimit || 0), num(b.discount || 0),
      JSON.stringify(txt(b.booker) ? [{ name: txt(b.booker), mobile: contact }] : []), 'active'
    ]);
    return { account: rows.account(await c.one('SELECT * FROM accounts WHERE id = ?', [id])) };
  });
}

async function setStatus(id, status) {
  const r = await db.run('UPDATE accounts SET status = ? WHERE id = ?', [status === 'paused' ? 'paused' : 'active', id]);
  if (!r.affectedRows) throw new Error('Account not found');
  return { account: rows.account(await db.one('SELECT * FROM accounts WHERE id = ?', [id])) };
}

module.exports = { accounts, saveAccount, setStatus };
