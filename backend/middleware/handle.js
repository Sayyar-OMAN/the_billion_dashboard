/**
 * Turns a controller function (req, res) → result object into an Express handler.
 *  - read(fn): GET read models. Result → 200 { ok: true, ...result }; an error goes to the error handler (500 "Something went wrong").
 *  - act(fn):  changes. Result → 200 { ok: true, ...result }; an error is shown to the user: status e.status || 400,
 *              { ok: false, error: e.message } — database errors (ER_*) are logged and reported as "Could not save, please try again."
 */
const asyncHandler = require('./asyncHandler');

const read = fn => asyncHandler(async (req, res) => { res.json({ ok: true, ...(await fn(req, res)) }); });

const act = fn => async (req, res) => {
  try { res.json({ ok: true, ...((await fn(req, res)) || {}) }); } catch (e) {
    const dbError = e.code && /^ER_/.test(e.code);
    if (dbError) console.error('[db]', e.message);
    res.status(e.status || 400).json({ ok: false, error: dbError ? 'Could not save, please try again.' : e.message || String(e) });
  }
};

module.exports = { read, act };
