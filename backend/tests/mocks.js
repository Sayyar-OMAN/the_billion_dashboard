/** Mock file server and mock upstream (passenger / driver backends) for the dashboard unit tests. */
const http = require('http');

function start(handler) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => { const r = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) }; seen.push(r); handler(r, res, seen); });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, seen, url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise(c => srv.close(c)) })));
}

/** file server: POST /files/:bucket → 201 file, GET /files/docs/:id (token) → bytes, DELETE → ok */
function fileServer(token, image) {
  let n = 0;
  return start((r, res) => {
    const authed = r.headers.authorization === `Bearer ${token}`;
    res.setHeader('Content-Type', 'application/json');
    if (!authed) { res.statusCode = 401; return res.end('{"ok":false}'); }
    if (r.method === 'POST') {
      const bucket = r.url.split('?')[0].split('/')[2];
      const id = `fMOCK${++n}xxxxxxxxxxxxxxxx`;
      res.statusCode = 201;
      return res.end(JSON.stringify({ ok: true, file: { id, bucket, url: `http://files.test/files/${bucket}/${id}` } }));
    }
    if (r.method === 'GET' && r.url.startsWith('/files/docs/fMOCKDOC')) { res.setHeader('Content-Type', 'image/png'); return res.end(image); }
    if (r.method === 'DELETE') return res.end('{"ok":true}');
    res.statusCode = 404; res.end('{"ok":false}');
  });
}

/** upstream: echoes what it received (status 401 when the path contains "unauth", text for "/text") */
function upstream(name) {
  return start((r, res) => {
    if (r.url.includes('/text')) { res.setHeader('Content-Type', 'text/plain'); return res.end('plain ' + name); }
    res.statusCode = r.url.includes('unauth') ? 401 : 200;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Secret-Upstream', 'must-not-pass');
    res.end(JSON.stringify({ ok: r.url.includes('unauth') ? false : true, name, method: r.method, url: r.url, headers: r.headers, body: r.body.toString('utf8') }));
  });
}
module.exports = { fileServer, upstream };
