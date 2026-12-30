/** Sidebar (partials/head.ejs): logo, collapse, grouped navigation with badges, language, signed-in user, sign out */
import { Link, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { post } from '../api.js';
import { withBase } from '../base.js';

export const NAV = [['overview', 'layout-grid', '/'], ['bookings', 'list-ordered', '/bookings'], ['dispatch', 'route', '/dispatch'], ['fleet', 'car', '/fleet'], ['drivers', 'users', '/drivers'], ['@business'], ['customers', 'user', '/customers'], ['accounts', 'building-2', '/accounts'], ['promos', 'receipt', '/promos'], ['payments', 'wallet', '/payments'], ['messages', 'send', '/messages'], ['@setup'], ['pricing', 'tags', '/pricing'], ['routes', 'navigation', '/routes'], ['settings', 'sliders-horizontal', '/settings']];

export default function Sidebar({ nav, onToggleMini }) {
  const { t, initials, toggleLang } = useI18n();
  const { user, setUser, badges } = useApp();
  const navigate = useNavigate();

  async function logout(e) {
    e.preventDefault();
    try { await post('/api/auth/logout', {}); } catch { /* signed out anyway */ }
    setUser(null);
    navigate('/login', { replace: true });
  }

  return (
    <aside className="side">
      <div className="side__top">
        <Link className="side__logo" to="/" aria-label="The Billion Control">
          <img className="side__full" src={withBase('/brand/tbp-logo-ink.svg')} alt="The Billion" width="132" height="31" />
          <img className="side__mark" src={withBase('/brand/tbp-mark-ink.svg')} alt="" width="30" height="30" />
        </Link>
        <button className="iconbtn side__collapse" type="button" onClick={onToggleMini} aria-label={t('app.collapse')}><Icon name="panel-left" size={18} className="flip" /></button>
      </div>
      <nav className="side__nav" aria-label="Main">
        {NAV.map(n => {
          if (n[0][0] === '@') return <p key={n[0]} className="side__group">{t('v2.group.' + n[0].slice(1))}</p>;
          const on = nav === n[0];
          return (
            <Link key={n[0]} to={n[2]} className={on ? 'is-active' : ''} aria-current={on ? 'page' : undefined} title={t('nav.' + n[0])}>
              <Icon name={n[1]} size={18} /><span>{t('nav.' + n[0])}</span>
              {badges[n[0]] ? <b className="badge" data-badge={n[0]}>{badges[n[0]]}</b> : null}
            </Link>
          );
        })}
      </nav>
      <div className="side__foot">
        <a className="side__lang" href="#lang" onClick={e => { e.preventDefault(); toggleLang(); }}><Icon name="globe" size={16} /><span>{t('app.lang')}</span></a>
        {user ? (
          <div className="me">
            <span className="avatar avatar--ink">{initials(user.name)}</span>
            <span className="me__txt"><strong>{user.name}</strong><small>{user.email}</small></span>
            <form onSubmit={logout}><button className="iconbtn" type="submit" title={t('app.logout')} aria-label={t('app.logout')}><Icon name="log-out" size={16} className="flip" /></button></form>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
