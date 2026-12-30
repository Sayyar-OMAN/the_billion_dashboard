/** pages/login.ejs — the .login grid sits on a wrapper div instead of <body>, same look */
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { api } from '../api.js';
import { withBase } from '../base.js';

export default function Login() {
  const { t, toggleLang } = useI18n();
  const { user, setUser, reload } = useApp();
  const navigate = useNavigate();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.title = t('login.title') + ' — The Billion'; }, [t]);
  if (user) return <Navigate to="/" replace />;

  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget;
    setBusy(true); setError(false);
    try {
      const d = await api('POST', '/api/auth/login', { email: f.email.value.trim(), password: f.password.value }, { quiet401: true });
      setUser(d.user); reload();
      navigate('/', { replace: true });
    } catch {
      setError(true); setBusy(false);
      f.password.value = '';
    }
  }

  return (
    <div className="login">
      <div className="login__art" aria-hidden="true"><img src={withBase('/brand/tbp-mark-white.svg')} alt="" /></div>
      <main className="login__box">
        <img src={withBase('/brand/tbp-logo-ink.svg')} alt="The Billion" width="160" height="37" />
        <h1>{t('login.title')}</h1>
        <p className="muted small">{t('login.note')}</p>
        <form className="login__form" onSubmit={submit}>
          <label className="f"><span>{t('login.email')}</span><input name="email" type="email" autoComplete="username" required dir="ltr" autoFocus /></label>
          <label className="f"><span>{t('login.password')}</span><input name="password" type="password" autoComplete="current-password" required dir="ltr" /></label>
          {error ? <p className="form-error">{t('login.error')}</p> : null}
          <button className={'btn btn--ink btn--block' + (busy ? ' is-busy' : '')} type="submit">{t('login.submit')}</button>
        </form>
        <a className="side__lang" href="#lang" onClick={e => { e.preventDefault(); toggleLang(); }}><Icon name="globe" size={16} /><span>{t('app.lang')}</span></a>
      </main>
    </div>
  );
}
