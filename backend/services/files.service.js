/**
 * Client for the file storage server (file_storage_server_the_billion).
 * Car photos go to the public "cars" bucket; driver documents live in the private "docs" bucket.
 */
const app = require('../config/app');

const headers = () => ({ Authorization: `Bearer ${app.fileServer.token}` });

/** dataUrl "data:image/jpeg;base64,..." → { id, url } */
async function upload(bucket, dataUrl, owner = '') {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Please choose a JPG, PNG or WebP photo');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 5 * 1024 * 1024) throw new Error('The photo must be under 5 MB');
  const res = await fetch(`${app.fileServer.url}/files/${bucket}?owner=${encodeURIComponent(owner)}`, {
    method: 'POST', headers: { ...headers(), 'Content-Type': m[1] }, body: buf, signal: AbortSignal.timeout(20000)
  }).catch(() => null);
  const out = res && await res.json().catch(() => null);
  if (!res || !res.ok || !out?.ok) throw new Error(out?.error || 'The file server is not reachable — try again');
  return out.file;
}

/** Remove an uploaded file by id or by its public URL (stock photos are ignored). */
async function remove(idOrUrl) {
  const id = /\/files\/[a-z]+\/([A-Za-z0-9_-]+)/.exec(String(idOrUrl || ''))?.[1] || (/^[A-Za-z0-9_-]{10,}$/.test(String(idOrUrl || '')) ? idOrUrl : null);
  if (!id) return;
  await fetch(`${app.fileServer.url}/files/${id}`, { method: 'DELETE', headers: headers(), signal: AbortSignal.timeout(10000) }).catch(() => {});
}

/** A private file (driver document) → { type, body } or null when the file server does not have it. */
async function getPrivate(id) {
  const r = await fetch(`${app.fileServer.url}/files/docs/${encodeURIComponent(id)}`, { headers: headers(), signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r || !r.ok) return null;
  return { type: r.headers.get('content-type') || 'image/jpeg', body: Buffer.from(await r.arrayBuffer()) };
}

module.exports = { upload, remove, getPrivate };
