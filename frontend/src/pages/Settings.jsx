/** pages/settings.ejs + change password (v2.js). System values come from GET /api/config. */
import { useState } from 'react';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { post } from '../api.js';
import { formData } from '../components/Dialogs.jsx';

export default function Settings() {
  const { t } = useI18n();
  const { user, config, reloadWith } = useApp();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(0);
  const cfg = config || {};

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await post('/api/settings/password', formData(e.currentTarget)); setKey(k => k + 1); reloadWith('✓'); }
    catch (ex) { setErr(ex.message); }
    setBusy(false);
  }

  return (
    <div className="grid2">
      <section className="card reveal">
        <div className="card__head"><h2>{t('v2.settings.password')}</h2></div>
        <form key={key} className="form-grid" noValidate onSubmit={submit}>
          <label className="f f--full"><span>{t('v2.settings.current')}</span><input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="f"><span>{t('v2.settings.new')}</span><input name="next" type="password" autoComplete="new-password" minLength={10} required /></label>
          <label className="f"><span>{t('v2.settings.confirm')}</span><input name="confirm" type="password" autoComplete="new-password" minLength={10} required /></label>
          <p className="muted small f--full">{t('v2.settings.rule')}</p>
          <p className="form-error f--full" hidden={!err}>{err}</p>
          <div className="f f--full"><button className={'btn btn--ink' + (busy ? ' is-busy' : '')} type="submit">{t('common.save')}</button></div>
        </form>
      </section>
      <section className="card reveal" style={{ '--d': 1 }}>
        <div className="card__head"><h2>{t('v2.settings.system')}</h2></div>
        <div className="lines">
          <div><span>{t('v2.settings.signedIn')}</span><span>{user?.email}</span></div>
          <div><span>{t('v2.settings.share')}</span><span className="mono">{cfg.driverShare != null ? Math.round(cfg.driverShare * 100) + '%' : '—'}</span></div>
          <div><span>{t('v2.settings.vat')}</span><span className="mono">{cfg.vatRate != null ? Math.round(cfg.vatRate * 100) + '%' : '—'}</span></div>
          <div><span>{t('v2.settings.sync')}</span><span>{cfg.websiteUrl || cfg.website?.url || t('v2.settings.syncOff')}</span></div>
          <div><span>{t('v2.settings.timezone')}</span><span>{cfg.timezone || 'Asia/Muscat'}</span></div>
        </div>
        <p className="muted small" style={{ marginTop: 12 }}>{t('v2.settings.configNote')}</p>
      </section>
    </div>
  );
}
