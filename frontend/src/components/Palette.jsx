/** ⌘K / Ctrl+K command palette: jump to a page, or search bookings, customers, drivers and cars (/api/search) */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { get, enc } from '../api.js';

export const PAGES = [['overview', 'layout-grid', '/'], ['bookings', 'list-ordered', '/bookings'], ['dispatch', 'route', '/dispatch'], ['fleet', 'car', '/fleet'], ['drivers', 'users', '/drivers'], ['customers', 'user', '/customers'], ['accounts', 'building-2', '/accounts'], ['promos', 'receipt', '/promos'], ['payments', 'wallet', '/payments'], ['messages', 'send', '/messages'], ['pricing', 'tags', '/pricing'], ['routes', 'navigation', '/routes'], ['settings', 'sliders-horizontal', '/settings']];

const RESULT_ICON = { booking: 'list-ordered', customer: 'user', driver: 'users', car: 'car' };
const resultHref = r => (r.type === 'booking' ? '/bookings?q=' + enc(r.id) : r.type === 'customer' ? '/customers?q=' + enc(r.title) : r.type === 'driver' ? '/drivers' : '/fleet');

export default function Palette({ open, setOpen }) {
  const { t } = useI18n();
  const { openBooking } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null); // null = show the page list
  const [idx, setIdx] = useState(0);
  const input = useRef(null);
  const list = useRef(null);
  const timer = useRef(0);

  // the list as items: { key, icon, title, sub, go }
  const items = results === null
    ? PAGES.map(([k, ic, href]) => ({ key: k, icon: ic, title: t('nav.' + k), href, go: () => navigate(href) }))
    : results.map(r => ({ key: r.type + r.id, icon: RESULT_ICON[r.type], title: r.title, sub: `${t('palette.' + r.type)} · ${r.sub}`, href: resultHref(r), go: r.type === 'booking' ? () => openBooking(r.id) : () => navigate(resultHref(r)) }));

  const close = () => setOpen(false);
  const choose = it => { close(); it.go(); };

  useEffect(() => {
    // start from the page list every time (reset while closed, so the first frame is already right)
    if (!open) { clearTimeout(timer.current); setQ(''); setResults(null); setIdx(0); } else input.current?.focus();
  }, [open]);

  // global shortcut, and list keys while open (document-level, like the old app.js)
  const keys = useRef(null);
  keys.current = open ? onKeyDown : null;
  useEffect(() => {
    const k = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); return; }
      keys.current?.(e);
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [setOpen]);

  function onKeyDown(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = items.length; if (!n) return;
      const next = (idx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      setIdx(next);
      setTimeout(() => list.current?.querySelectorAll('.palette__item')[next]?.scrollIntoView({ block: 'nearest' }), 0);
    }
    if (e.key === 'Enter') { e.preventDefault(); if (items[idx]) choose(items[idx]); }
  }

  function onInput(e) {
    const v = e.target.value; setQ(v);
    clearTimeout(timer.current);
    const s = v.trim();
    if (s.length < 2) { setResults(null); setIdx(0); return; }
    timer.current = setTimeout(async () => {
      try { const { results: r } = await get('/api/search?q=' + enc(s)); setResults(r || []); setIdx(0); } catch { /* keep the list */ }
    }, 180);
  }

  if (!open) return null;
  return (
    <div className="palette">
      <div className="palette__scrim" onClick={close}></div>
      <div className="palette__box" role="dialog" aria-modal="true" aria-label={t('app.search')}>
        <label className="palette__input"><Icon name="search" size={18} /><input ref={input} autoFocus type="search" placeholder={t('app.search')} autoComplete="off" value={q} onChange={onInput} /><kbd>Esc</kbd></label>
        <div className="palette__list" ref={list}>
          {results === null ? <p className="palette__label">{t('palette.go')}</p> : !results.length ? <p className="palette__label">{t('palette.none')}</p> : null}
          {items.map((it, i) => (
            <a key={it.key} className={'palette__item' + (i === idx ? ' is-on' : '')} href={it.href}
              onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); choose(it); }}>
              <Icon name={it.icon} size={16} /><span>{it.title}</span>{it.sub ? <small>{it.sub}</small> : null}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
