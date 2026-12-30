/**
 * Signed-in shell: sidebar + top bar + page, and the things foot.ejs added to every page
 * (booking drawer, ⌘K palette, new-booking dialog, confirm box, toasts) and the live polling.
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import BookingDrawer from './BookingDrawer.jsx';
import Palette from './Palette.jsx';
import Toasts from './Toasts.jsx';
import { ConfirmDialog, NewBookingDialog } from './Dialogs.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { get, enc } from '../api.js';

const PATHS = { '/': 'overview', '/bookings': 'bookings', '/dispatch': 'dispatch', '/fleet': 'fleet', '/drivers': 'drivers', '/customers': 'customers', '/pricing': 'pricing', '/payments': 'payments', '/routes': 'routes', '/messages': 'messages', '/settings': 'settings', '/promos': 'promos', '/accounts': 'accounts' };
const LIVE_EVERY = 15000;

const Slot = createContext(null);
/** page buttons shown in the top bar, before "New booking" (the old `actions` of head.ejs) */
export function TopActions({ children }) {
  const el = useContext(Slot);
  return el ? createPortal(children, el) : null;
}

const readMini = () => { try { return localStorage.getItem('tb_mini') === '1'; } catch { return false; } };

export default function Layout() {
  const { t } = useI18n();
  const { setBadges, toast, openBooking } = useApp();
  const { pathname } = useLocation();
  const nav = PATHS[pathname.replace(/\/+$/, '') || '/'] || null;
  const [mini, setMini] = useState(readMini);
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [actionsEl, setActionsEl] = useState(null);
  const since = useRef(new Date().toISOString());

  useEffect(() => { document.title = (nav ? t('nav.' + nav) + ' — ' : '') + 'The Billion Control v2'; }, [nav, t]);
  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const toggleMini = () => setMini(m => { try { localStorage.setItem('tb_mini', m ? '0' : '1'); } catch { /* ignore */ } return !m; });

  // keyboard: Enter on a focused booking row opens it (rows are tabindex=0)
  useEffect(() => {
    const k = e => {
      const row = e.target.closest?.('tr[data-ref]');
      if (row && e.key === 'Enter') openBooking(row.dataset.ref);
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [openBooking]);
  // click on any row with data-ref (bookings, overview, payments, customers) opens the drawer
  const onMainClick = e => {
    const row = e.target.closest('tr[data-ref]');
    if (row && !e.target.closest('a,button,select,input,label')) openBooking(row.dataset.ref);
  };

  // live updates: new website bookings (toast) + dispatch badge, every 15 s while the tab is visible
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.hidden) return;
      try {
        const d = await get('/api/live?since=' + enc(since.current));
        since.current = d.now || since.current;
        (d.fresh || []).forEach(ref => toast(t('toast.newBooking', { ref })));
        setBadges(b => ({ ...b, dispatch: d.awaiting }));
      } catch { /* try again next time */ }
    }, LIVE_EVERY);
    return () => clearInterval(id);
  }, [toast, setBadges, t]);

  return (
    <Slot.Provider value={actionsEl}>
      <div className={'shell' + (mini ? ' is-mini' : '') + (menuOpen ? ' is-open' : '')}>
        <Sidebar nav={nav} onToggleMini={toggleMini} />
        <div className="scrim" onClick={() => setMenuOpen(false)}></div>
        <div className="main">
          <TopBar title={nav ? t('nav.' + nav) : ''} onMenu={() => setMenuOpen(true)} onSearch={() => setPaletteOpen(true)} onNewBooking={() => setNewOpen(true)} setActionsEl={setActionsEl} />
          <main className="content" id="main" onClick={onMainClick}>
            <Outlet />
          </main>
        </div>
      </div>
      <BookingDrawer />
      <Palette open={paletteOpen} setOpen={setPaletteOpen} />
      <NewBookingDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <ConfirmDialog />
      <Toasts />
    </Slot.Provider>
  );
}
