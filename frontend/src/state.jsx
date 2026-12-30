/**
 * App-wide state: signed-in user, /api/config, price list (used by the new-booking dialog, Dispatch, Routes),
 * sidebar badges, toasts, confirm box, booking drawer, and a "version" that every page re-fetches on.
 * reloadWith(msg) replaces the old "sessionStorage toast + location.reload()".
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { get } from './api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = checking, null = signed out
  const [config, setConfig] = useState(null);
  const [pricing, setPricing] = useState(null);
  const [badges, setBadges] = useState({});
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [drawerRef, setDrawerRef] = useState(null);
  const [drawerTick, setDrawerTick] = useState(0);
  const tid = useRef(0);

  const toast = useCallback((msg, kind = 'ok') => {
    if (!msg) return;
    const id = ++tid.current;
    setToasts(list => [...list, { id, msg, kind, out: false }]);
    setTimeout(() => {
      setToasts(list => list.map(x => (x.id === id ? { ...x, out: true } : x)));
      setTimeout(() => setToasts(list => list.filter(x => x.id !== id)), 400);
    }, 4200);
  }, []);

  const refreshBadges = useCallback(() => get('/api/badges').then(b => setBadges({ dispatch: b.dispatch, messages: b.messages })).catch(() => {}), []);
  const refreshPricing = useCallback(() => get('/api/pricing').then(p => setPricing(p.pricing)).catch(() => {}), []);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  const reloadWith = useCallback(msg => { if (msg) setTimeout(() => toast(msg), 300); reload(); }, [toast, reload]);

  // after every change: badges and the price list are fresh too
  useEffect(() => { if (user) { refreshBadges(); refreshPricing(); } }, [user, version, refreshBadges, refreshPricing]);

  const confirm = useCallback(text => new Promise(resolve => setConfirmState({ text, resolve })), []);
  const openBooking = useCallback(ref => { setDrawerRef(ref); setDrawerTick(x => x + 1); }, []);
  const closeBooking = useCallback(() => setDrawerRef(null), []);

  const value = useMemo(() => ({
    user, setUser, config, setConfig, pricing, setPricing, badges, setBadges, refreshBadges,
    version, reload, reloadWith, toast, toasts, confirm, confirmState, setConfirmState,
    drawerRef, drawerTick, openBooking, closeBooking
  }), [user, config, pricing, badges, refreshBadges, version, reload, reloadWith, toast, toasts, confirm, confirmState, drawerRef, drawerTick, openBooking, closeBooking]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** GET a read model; re-fetches when the url or the app version changes. Keeps the last data while loading. */
export function usePage(url) {
  const { version, toast } = useApp();
  const [state, setState] = useState({ data: null, error: null, url: null });
  useEffect(() => {
    let live = true;
    get(url).then(d => live && setState({ data: d, error: null, url }), e => { if (live && e.status !== 401) { setState(s => ({ ...s, error: e })); toast(e.message, 'error'); } });
    return () => { live = false; };
  }, [url, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
