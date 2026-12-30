/**
 * Sub-path support. Build with BASE_PATH=/thebillion-dashboard to serve under https://sayyar.om/thebillion-dashboard;
 * the same build also works at the root of its own domain (the backend answers on both), so the prefix
 * is picked at run time from the address the page was opened on.
 */
const BUILT = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
export const BASE = BUILT && (location.pathname === BUILT || location.pathname.startsWith(BUILT + '/')) ? BUILT : '';
/** '/brand/x.svg' → '/thebillion-dashboard/brand/x.svg' (or unchanged at the domain root) */
export const withBase = p => (p && p.startsWith('/') ? BASE + p : p);
