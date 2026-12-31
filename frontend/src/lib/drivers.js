/** Drivers for a booking: real distance from their last GPS point to the pickup, status, and the order to offer them in. */

/** straight-line km between two { lat, lng } points, or null */
export function km(a, b) {
  if (!a || !b || !Number.isFinite(a.lat) || !Number.isFinite(b.lat)) return null;
  const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const RANK = { available: 0, on_trip: 1, off: 2 };
const matches = (d, b) => !!(b && b.classId && d.car && d.car.use === b.classId);

/** drivers in the order to offer them for booking b: car of the booked class, online, nearest known position, rating */
export function rankDrivers(drivers, b) {
  const far = d => km(d.loc, b && b.pickupGeo) ?? 1e6;
  return [...drivers].sort((x, y) => Number(matches(y, b)) - Number(matches(x, b)) || (RANK[x.status] ?? 3) - (RANK[y.status] ?? 3) || far(x) - far(y) || (y.rating || 0) - (x.rating || 0));
}
export { matches as classMatch };

/** "12 min ago" / "3 h ago" / "2 days ago" (t = i18n) */
export function ago(t, iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (!Number.isFinite(m)) return '';
  if (m < 1) return t('v2.near.now');
  if (m < 60) return t('v2.near.minAgo', { n: m });
  const h = Math.round(m / 60);
  return h < 48 ? t('v2.near.hAgo', { n: h }) : t('v2.near.dAgo', { n: Math.round(h / 24) });
}

/** "4.2 km from the pickup · seen 12 min ago" or "No location yet" */
export function whereText(t, d, b) {
  if (!d.loc) return t('v2.near.noLoc');
  const k = km(d.loc, b && b.pickupGeo);
  const seen = t('v2.near.seen', { ago: ago(t, d.loc.at) });
  return k === null ? seen : `${t('v2.near.from', { km: k < 10 ? k.toFixed(1) : Math.round(k) })} · ${seen}`;
}

export const statusKey = s => (s === 'available' ? 'online' : s === 'on_trip' ? 'onTrip' : 'offline');
