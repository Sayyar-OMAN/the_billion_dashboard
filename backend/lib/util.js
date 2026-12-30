/** Small helpers shared by the read models and the API (dates in Muscat time, money with 3 decimals). */
const crypto = require('crypto');
const TZ = 'Asia/Muscat';

const dayKey = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d)); // YYYY-MM-DD
const todayKey = () => dayKey(Date.now());
const addDays = (key, n) => { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Start of a Muscat day (YYYY-MM-DD) as a UTC Date — Muscat is UTC+4 all year. */
const dayStart = key => new Date(`${key}T00:00:00+04:00`);
const r3 = n => Math.round(Number(n || 0) * 1000) / 1000;
const sum = (arr, f) => r3(arr.reduce((t, x) => t + (Number(f(x)) || 0), 0));
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const digits = s => String(s || '').replace(/\D/g, '');
const key8 = s => digits(s).slice(-8);
const iso = d => (d ? new Date(d).toISOString() : null);
/** prefix + time + 6 random hex characters (two ids made in the same millisecond never collide) */
const newId = p => p + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

module.exports = { TZ, dayKey, todayKey, addDays, dayStart, r3, sum, pct, digits, key8, iso, newId };
