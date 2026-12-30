/** Fixed order: read models are checked on the fresh seed first, then the files that change data. */
const Sequencer = require('@jest/test-sequencer').default;
const ORDER = ['auth', 'reads', 'bookings', 'fleet', 'admin', 'forward'];
const rank = p => { const i = ORDER.findIndex(n => p.replace(/\\/g, '/').endsWith(`/${n}.test.js`)); return i < 0 ? 99 : i; };
module.exports = class extends Sequencer { sort(tests) { return [...tests].sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path)); } };
