/** Unknown /api path → 404 JSON. Errors: bad / too large JSON body → 400 / 413, anything else → 500 "Something went wrong". */
const apiNotFound = (req, res) => res.status(404).json({ ok: false, error: 'Not found' });

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(err.status || 400).json({ ok: false, error: err.type === 'entity.too.large' ? 'Too large' : 'Invalid JSON' });
  console.error('[error]', req.method, req.originalUrl, err.message);
  res.status(500).json({ ok: false, error: 'Something went wrong' });
}

module.exports = { apiNotFound, errorHandler };
