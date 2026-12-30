/** pages/payments.ejs + pay drivers (app.js). Export CSV is a plain link to the backend. */
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import Pill from '../components/Pill.jsx';
import { TopActions } from '../components/Layout.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { post } from '../api.js';
import { withBase } from '../base.js';

export default function Payments() {
  const { t, lang, omr, omr0, date, serviceLabel } = useI18n();
  const { confirm, toast, reloadWith } = useApp();
  const { data } = usePage('/api/payments');
  const [busy, setBusy] = useState(false);
  const p = data?.p;
  const due = p ? p.kpi.dueDrivers : 0;

  async function payDrivers() {
    const amount = 'OMR ' + omr(due);
    if (!(await confirm(t('payments.confirmPay', { amount })))) return;
    setBusy(true);
    try { await post('/api/payouts', {}); reloadWith(t('payments.paid', { amount })); }
    catch (ex) { toast(ex.message, 'error'); }
    setBusy(false);
  }

  const actions = (
    <TopActions>
      <a className="btn btn--line" href={withBase('/export/payments.csv?lang=' + lang)}><Icon name="download" size={16} /><span>{t('payments.export')}</span></a>
      <button className={'btn btn--line' + (busy ? ' is-busy' : '')} type="button" onClick={payDrivers} disabled={!due}><Icon name="banknote" size={16} /><span>{t('payments.payDrivers')}</span></button>
    </TopActions>
  );
  if (!p) return actions;

  return (
    <>
      {actions}
      <section className="kpis">
        <Kpi i={0} ic="wallet" label={t('payments.collected')} value={'OMR ' + omr0(p.kpi.collected)} />
        <Kpi i={1} ic="clock" label={t('payments.pending')} value={'OMR ' + omr0(p.kpi.pending)} />
        <Kpi i={2} ic="shield-check" label={t('payments.deposits')} value={'OMR ' + omr0(p.kpi.deposits)} />
        <Kpi i={3} ic="banknote" label={t('payments.due')} value={'OMR ' + omr0(p.kpi.dueDrivers)} sub={t('payments.dueSub', { n: p.kpi.owedCount })} />
      </section>
      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad"><h2>{t('payments.tx')}</h2></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('col.booking')}</th><th>{t('col.customer')}</th><th>{t('col.service')}</th><th>{t('col.method')}</th><th>{t('col.date')}</th><th>{t('col.status')}</th><th className="num">{t('col.amount')}</th></tr></thead>
            <tbody>
              {p.tx.slice(0, 150).map(b => (
                <tr key={b.ref} className="row-link" tabIndex={0} data-ref={b.ref}>
                  <td className="mono">{b.ref}</td>
                  <td>{b.customer ? b.customer.name : '—'}</td>
                  <td>{serviceLabel(b)}</td>
                  <td><span className="method"><Icon name={b.method === 'invoice' ? 'file-text' : b.method === 'cash' ? 'banknote' : 'credit-card'} size={14} />{t('method.' + b.method)}{b.card ? ' •• ' + b.card : ''}</span></td>
                  <td className="small nowrap">{date(b.pickupAt)}</td>
                  <td><Pill kind="pay" value={b.payStatus} /></td>
                  <td className={'num mono' + (b.payStatus === 'refunded' ? ' refund' : '')}>{b.payStatus === 'refunded' ? '−' + omr(b.refund || 0) : omr(b.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
