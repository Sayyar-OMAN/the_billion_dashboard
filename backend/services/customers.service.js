/** Customers: list with KPIs and search; passenger-app accounts (staff confirm the owner, set a temporary password). */
const db = require('../lib/db');
const trips = require('../lib/trips');
const auth = require('../lib/auth');
const { dayKey, todayKey, r3, sum } = require('../lib/util');
const { loadPeople, loadBookings } = require('./common.service');

async function customers(q = '') {
  const [P, all] = await Promise.all([loadPeople(), loadBookings('1 ORDER BY pickup_at DESC')]);
  const month = todayKey().slice(0, 7);
  const ql = String(q || '').trim().toLowerCase();
  const list = P.customers.map(c => {
    const mine = all.filter(b => b.customerId === c.id);
    return { ...c, password: undefined, hasApp: !!c.password && !c.closed, bookings: c.pastBookings + mine.length, spent: r3(c.pastSpent + sum(mine, b => b.amount)), last: mine[0] || null };
  }).filter(c => !ql || (c.name + ' ' + c.mobile).toLowerCase().includes(ql))
    .sort((a, b) => (b.last?.pickupAt || '').localeCompare(a.last?.pickupAt || ''));
  return {
    list,
    kpi: {
      total: P.customers.length,
      newThisMonth: P.customers.filter(c => dayKey(c.createdAt).slice(0, 7) === month).length,
      repeat: list.length ? Math.round((list.filter(c => c.bookings > 1).length / list.length) * 100) : 0,
      corporate: P.customers.filter(c => c.type === 'corporate').length
    }
  };
}

const openCustomer = async id => {
  const c = await db.one('SELECT id, name FROM customers WHERE id = ? AND closed_at IS NULL', [id]);
  if (!c) throw new Error('Customer not found');
  return c;
};

/** staff confirmed who owns the mobile → older bookings of that number show in the passenger app */
async function verify(id, user) {
  const c = await openCustomer(id);
  await db.run('UPDATE customers SET verified = 1 WHERE id = ?', [id]);
  await trips.log(db, 'customer', `${c.name}: app account confirmed by ${user.email}`);
  return {};
}

/** temporary password after a "forgot password" request (staff confirm the caller first → account verified) */
async function setPassword(id, pw, user) {
  const c = await openCustomer(id);
  if (String(pw || '').length < 8) throw new Error('Use at least 8 characters');
  await db.run('UPDATE customers SET password = ?, verified = 1, app_since = COALESCE(app_since, ?) WHERE id = ?', [auth.hashPassword(String(pw)), new Date(), id]);
  await trips.log(db, 'customer', `${c.name}: temporary app password set by ${user.email}`);
  return {};
}

module.exports = { customers, verify, setPassword };
