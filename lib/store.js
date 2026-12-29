/**
 * Tiny JSON database (data/db.json). Good for launch and small teams;
 * swap these functions for PostgreSQL / MySQL later without touching the pages.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'db.json');
let db = null;

function load() {
  if (!fs.existsSync(FILE)) require('../scripts/seed').seed();
  db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  return db;
}
function get() { return db || load(); }
function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE); // atomic replace
}
const find = (col, key, val) => get()[col].find(x => x[key] === val);

module.exports = { get, save, load, find, FILE };
