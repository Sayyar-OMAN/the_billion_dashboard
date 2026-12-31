/**
 * Map point of a typed address, so a booking made on the dashboard can be drawn on the maps too.
 * Asks the website backend (it holds the Google key: GET /api/maps/geocode?q=). null when it cannot tell
 * (address not found, maps not set up, backend slow or down): the booking is never held up for it.
 */
const appCfg = require('../config/app');

const cache = new Map();

async function locate(text) {
  const q = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (q.length < 3) return null;
  if (cache.has(q)) return cache.get(q);
  let point = null;
  try {
    const r = await fetch(`${appCfg.passengerApi}/api/maps/geocode?` + new URLSearchParams({ q, lang: 'en' }), { signal: AbortSignal.timeout(4000) });
    const d = await r.json();
    if (d && d.ok && d.found && Number.isFinite(d.lat) && Number.isFinite(d.lng)) point = { lat: d.lat, lng: d.lng };
  } catch { return null; } // not cached: try again next time
  if (cache.size > 500) cache.clear();
  cache.set(q, point);
  return point;
}

/** { lat, lng } → what the bookings table keeps (rounded, with a Google Maps link), or null */
function toGeo(g) {
  const lat = Number(g?.lat), lng = Number(g?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const p = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  return { ...p, url: `https://www.google.com/maps?q=${p.lat},${p.lng}` };
}

module.exports = { locate, toGeo };
