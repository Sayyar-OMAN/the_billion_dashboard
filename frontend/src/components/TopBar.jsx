/** Top bar (partials/head.ejs): menu (mobile), page title, search (⌘K), today chip with live dot, page actions, new booking */
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

export default function TopBar({ title, onMenu, onSearch, onNewBooking, setActionsEl }) {
  const { t, todayLabel } = useI18n();
  const [stuck, setStuck] = useState(false);
  const slot = useRef(null);
  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { setActionsEl(slot.current); return () => setActionsEl(null); }, [setActionsEl]);
  return (
    <header className={'top' + (stuck ? ' is-stuck' : '')}>
      <button className="iconbtn top__menu" type="button" onClick={onMenu} aria-label={t('app.menu')}><Icon name="menu" size={20} /></button>
      <h1 className="top__title">{title}</h1>
      <button className="search" type="button" onClick={onSearch}>
        <Icon name="search" size={16} /><span>{t('app.search')}</span><kbd>⌘K</kbd>
      </button>
      <div className="top__end">
        <span className="chip"><span className="livedot" title={t('app.live')}></span><Icon name="calendar" size={15} />{todayLabel()}</span>
        {/* page actions (Auto-assign, Add car, Export CSV…) are portalled here; display:contents keeps the flex layout identical */}
        <span ref={slot} style={{ display: 'contents' }}></span>
        <button className="btn btn--ink" type="button" onClick={onNewBooking}><Icon name="plus" size={16} /><span>{t('app.newBooking')}</span></button>
      </div>
    </header>
  );
}
