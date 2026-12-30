/** pages/customers.ejs + verify / temporary password (public/js/v2.js) */
import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import { Modal, ModalHead, ModalFoot, FormError } from '../components/Dialogs.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { post, enc } from '../api.js';

/** was window.prompt(); now a small dialog with the same text */
function TempPasswordDialog({ customer, onClose }) {
  const { t } = useI18n();
  const { toast } = useApp();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  async function submit(e) {
    e.preventDefault();
    const pw = input.current.value;
    if (!pw) { input.current.focus(); return; }
    setBusy(true);
    try { await post(`/api/customers/${enc(customer.id)}/password`, { password: pw }); onClose(); toast(t('v2.customers.tempDone')); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} className="modal modal--sm">
      <form className="modal__card" noValidate onSubmit={submit}>
        <ModalHead title={t('v2.customers.tempPwTitle')} onClose={onClose} />
        <p className="confirm__text">{t('v2.customers.tempPrompt', { name: customer.name })}</p>
        <div className="form-grid">
          <label className="f f--full"><span>{t('login.password')}</span><input ref={input} name="password" type="text" minLength={8} autoComplete="off" dir="ltr" required autoFocus /></label>
        </div>
        <FormError msg={err} />
        <ModalFoot onClose={onClose} busy={busy} />
      </form>
    </Modal>
  );
}

export default function Customers() {
  const { t, num, omr, day, initials, serviceLabel } = useI18n();
  const { confirm, reloadWith, toast } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q') || '';
  const { data } = usePage('/api/customers?q=' + enc(q));
  const [tempFor, setTempFor] = useState(null);
  if (!data) return null;
  const c = data.c;

  async function verify(x) {
    if (!(await confirm(t('v2.customers.verifyConfirm')))) return;
    try { await post(`/api/customers/${enc(x.id)}/verify`, {}); reloadWith('✓ ' + x.name); }
    catch (ex) { toast(ex.message, 'error'); }
  }

  return (
    <>
      <section className="kpis">
        <Kpi i={0} ic="users" label={t('customers.total')} value={num(c.kpi.total, 0)} />
        <Kpi i={1} ic="plus" label={t('customers.newMonth')} value={c.kpi.newThisMonth} />
        <Kpi i={2} ic="refresh-cw" label={t('customers.repeat')} value={c.kpi.repeat + '%'} />
        <Kpi i={3} ic="building-2" label={t('customers.corporate')} value={c.kpi.corporate} />
      </section>
      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad">
          <h2>{t('customers.recent')}</h2>
          <form className="filter" key={q} onSubmit={e => { e.preventDefault(); navigate('/customers?q=' + enc(e.currentTarget.q.value)); }}>
            <Icon name="search" size={15} /><input name="q" defaultValue={q} placeholder={t('customers.search')} aria-label={t('customers.search')} />
          </form>
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('col.customer')}</th><th>{t('col.mobile')}</th><th>{t('col.type')}</th><th className="num">{t('col.bookings')}</th><th className="num">{t('col.spent')}</th><th>{t('col.last')}</th><th>{t('col.language')}</th><th>{t('v2.customers.app')}</th></tr></thead>
            <tbody>
              {c.list.map(x => (
                <tr key={x.id} {...(x.last ? { className: 'row-link', tabIndex: 0, 'data-ref': x.last.ref } : {})}>
                  <td><span className="who"><span className="avatar avatar--sm">{initials(x.name)}</span><span>{x.name}</span></span></td>
                  <td className="mono" dir="ltr">{x.mobile}</td>
                  <td><span className={`tag tag--${x.type}`}>{t('custType.' + x.type)}</span></td>
                  <td className="num mono">{x.bookings}</td>
                  <td className="num mono">{omr(x.spent)}</td>
                  <td className="small">{x.last ? day(x.last.pickupAt) + ', ' + serviceLabel(x.last).toLowerCase() : '—'}</td>
                  <td className="small">{t('langName.' + x.lang)}</td>
                  <td className="small">{x.hasApp ? (
                    <>
                      <span className="ok small"><Icon name="smartphone" size={13} />{t('v2.customers.hasApp')}</span>{' '}
                      {x.verified === false ? <><button className="btn btn--line btn--sm" type="button" onClick={() => verify(x)}>{t('v2.customers.verify')}</button>{' '}</> : null}
                      <button className="btn btn--line btn--sm" type="button" onClick={() => setTempFor(x)}>{t('v2.customers.tempPw')}</button>
                    </>
                  ) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {tempFor ? <TempPasswordDialog customer={tempFor} onClose={() => setTempFor(null)} /> : null}
    </>
  );
}
