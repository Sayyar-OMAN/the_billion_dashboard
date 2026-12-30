/** Contact messages from the website / apps. */
const db = require('../lib/db');
const rows = require('../lib/rows');

async function messages() {
  const list = (await db.q('SELECT * FROM messages ORDER BY created_at DESC')).map(rows.message);
  return { list, open: list.filter(m => !m.done).length };
}

async function setDone(id, done) {
  const r = await db.run('UPDATE messages SET done = ? WHERE id = ?', [done ? 1 : 0, id]);
  if (!r.affectedRows) throw new Error('Message not found');
  return { message: rows.message(await db.one('SELECT * FROM messages WHERE id = ?', [id])) };
}

module.exports = { messages, setDone };
