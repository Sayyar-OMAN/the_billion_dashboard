/**
 * MySQL connection pool (mysql2). Settings come from .env: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME.
 * Times are read and written as UTC; DATE columns come back as 'YYYY-MM-DD' strings; DECIMAL as numbers.
 */
const mysql = require('mysql2/promise');

let pool = null;

function config(extra = {}) {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    timezone: 'Z',
    dateStrings: ['DATE'],
    decimalNumbers: true,
    charset: 'utf8mb4_unicode_ci',
    connectTimeout: 15000,
    ...extra
  };
}

function get() {
  if (!pool) {
    if (!process.env.DB_NAME) throw new Error('DB_NAME is not set (see .env.example)');
    pool = mysql.createPool(config({ database: process.env.DB_NAME, waitForConnections: true, connectionLimit: Number(process.env.DB_POOL || 10) }));
    // the MySQL server runs on Muscat time: make NOW() / CURRENT_TIMESTAMP defaults UTC like everything we write
    pool.pool.on('connection', conn => conn.query("SET time_zone = '+00:00'"));
  }
  return pool;
}

/** rows of a SELECT */
async function q(sql, params = []) { const [rows] = await get().query(sql, params); return rows; }
/** first row or null */
async function one(sql, params = []) { const rows = await q(sql, params); return rows[0] || null; }
/** INSERT / UPDATE / DELETE → result (affectedRows, insertId) */
async function run(sql, params = []) { const [res] = await get().query(sql, params); return res; }

/** Run fn(conn) inside a transaction; conn has the same q / one / run helpers. */
async function tx(fn) {
  const conn = await get().getConnection();
  const c = {
    q: async (s, p = []) => (await conn.query(s, p))[0],
    one: async (s, p = []) => (await conn.query(s, p))[0][0] || null,
    run: async (s, p = []) => (await conn.query(s, p))[0]
  };
  try {
    await conn.beginTransaction();
    const out = await fn(c);
    await conn.commit();
    return out;
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    conn.release();
  }
}

const json = v => (v === undefined || v === null ? null : JSON.stringify(v));

async function close() { if (pool) await pool.end(); pool = null; }

module.exports = { get, q, one, run, tx, json, close, config };
