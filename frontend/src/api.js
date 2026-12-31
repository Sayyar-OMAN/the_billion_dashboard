/**
 * fetch wrapper for the dashboard backend (same origin: /api, proxied to :4001 in development).
 * Session = HttpOnly cookie tb_session, so requests go with credentials: 'same-origin'.
 * Every non-GET sends JSON (the backend refuses other bodies). 401 anywhere → sign-in page.
 */
import { withBase } from './base.js';

let onSignedOut = () => {};
export const setSignedOutHandler = fn => { onSignedOut = fn; };

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function api(method, url, body, { quiet401 = false } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (method !== 'GET') { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body || {}); }
  let res;
  try { res = await fetch(withBase(url), opts); }
  catch { throw new ApiError('Network error. Please check the connection and try again.', 0); }
  if (res.status === 401 && !quiet401) { onSignedOut(); throw new ApiError('Signed out', 401); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new ApiError(data.error || (res.status === 413 ? 'The photo is too large' : res.status === 429 ? 'Too many attempts. Please wait a few minutes.' : 'Something went wrong. Please try again.'), res.status);
  }
  return data;
}

export const get = (url, o) => api('GET', url, undefined, o);
export const post = (url, body) => api('POST', url, body);
export const patch = (url, body) => api('PATCH', url, body);
export const put = (url, body) => api('PUT', url, body);
/** DELETE goes with an empty JSON body too (the backend refuses changes without one) */
export const del = (url, body) => api('DELETE', url, body);
export const enc = encodeURIComponent;
