/** Input cleaning shared by the services that save forms. */
const { r3 } = require('../lib/util');

/** text without < >, trimmed, at most max characters */
const txt = (v, max = 80) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
/** whole number ≥ min, otherwise null */
const int = (v, min = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= min ? n : null; };
/** number ≥ min with 3 decimals, otherwise throws "Please enter a valid number" */
const num = (v, min = 0) => { const x = Number(v); if (!Number.isFinite(x) || x < min) throw new Error('Please enter a valid number'); return r3(x); };
/** YYYY-MM-DD */
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''));
/** an error shown to the user with an HTTP status (e.g. 409 when other records still depend on the row) */
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

module.exports = { txt, int, num, isDate, fail };
