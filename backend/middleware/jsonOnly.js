/** API changes must be JSON from our own pages (blocks cross-site form posts): any non-GET without a JSON body → 415. */
module.exports = (req, res, next) => {
  if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ ok: false, error: 'JSON only' });
  next();
};
