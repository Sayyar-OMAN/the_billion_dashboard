/**
 * The apps' old paths → the new backends (mounted before any body parsing, so bodies pass through untouched).
 * forward(() => baseUrl) sends the request to baseUrl + originalUrl and copies back status, body and a few headers;
 * the upstream cannot be reached → 502.
 */
const REQUEST_HEADERS = ['content-type', 'authorization', 'accept', 'accept-language', 'user-agent'];
const RESPONSE_HEADERS = ['content-type', 'cache-control', 'access-control-allow-origin'];

function forward(target) {
  return async (req, res) => {
    const url = target() + req.baseUrl + req.url; // without any BASE_PATH prefix (see app.js)
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const hdr = {};
    for (const h of REQUEST_HEADERS) if (req.headers[h]) hdr[h] = req.headers[h];
    hdr['x-forwarded-for'] = req.ip;
    try {
      const r = await fetch(url, { method: req.method, headers: hdr, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks), signal: AbortSignal.timeout(30000) });
      res.status(r.status);
      for (const h of RESPONSE_HEADERS) if (r.headers.get(h)) res.set(h, r.headers.get(h));
      res.send(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      console.warn('[forward]', req.method, url, e.message);
      res.status(502).json({ ok: false, error: 'Service unavailable, please try again.' });
    }
  };
}

module.exports = forward;
