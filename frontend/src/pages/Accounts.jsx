/** pages/accounts.ejs */
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import LiveSwitch from '../components/LiveSwitch.jsx';
import AddForm from '../components/AddForm.jsx';
import EditDialog, { EditButton } from '../components/EditDialog.jsx';
import { useI18n } from '../i18n.jsx';
import { usePage } from '../state.jsx';
import { enc } from '../api.js';
import { withBase } from '../base.js';

/** this month in Muscat, as YYYY-MM */
const thisMonth = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 7);

const nextInvoiceRun = () => { const d = new Date(); d.setMonth(d.getMonth() + 1, 1); return d.toISOString(); };

/** the fields of the add form and the edit dialog; v = the account being edited (all its bookers, comma-separated) */
function AccountFields({ v }) {
  const { t } = useI18n();
  return (
    <>
      <label className="f"><span>{t('v2.accounts.company')}</span><input name="name" required defaultValue={v?.name} /></label>
      <label className="f"><span>{t('col.mobile')}</span><input name="contact" type="tel" required dir="ltr" placeholder="+968" defaultValue={v?.contact} /></label>
      <label className="f"><span>{t('v2.accounts.email')}</span><input name="email" type="email" dir="ltr" defaultValue={v?.email || ''} /></label>
      {v
        ? <label className="f"><span>{t('v2.accounts.bookersList')}</span><input name="bookers" defaultValue={(v.bookers || []).map(b => b.name).join(', ')} /></label>
        : <label className="f"><span>{t('v2.accounts.booker')}</span><input name="booker" /></label>}
      <label className="f"><span>{t('v2.accounts.billing')}</span><select name="billing" defaultValue={v?.billing || 'monthly'}><option value="monthly">{t('v2.accounts.monthly')}</option><option value="per_trip">{t('v2.accounts.per_trip')}</option></select></label>
      <label className="f"><span>{t('v2.accounts.credit')} (OMR)</span><input name="creditLimit" type="number" min="0" step="100" defaultValue={v ? v.creditLimit : '2000'} dir="ltr" /></label>
      <label className="f"><span>{t('v2.accounts.discount')} (%)</span><input name="discount" type="number" min="0" max="50" defaultValue={v ? v.discount : '0'} dir="ltr" /></label>
    </>
  );
}

export default function Accounts() {
  const { t, lang, omr, omr0, date, initials } = useI18n();
  const { data } = usePage('/api/accounts');
  const [edit, setEdit] = useState(null);
  const [month, setMonth] = useState(thisMonth);
  const statementUrl = id => withBase('/export/accounts/' + enc(id) + '/statement.pdf?month=' + (month || thisMonth()) + '&lang=' + lang);
  if (!data) return null;
  const a = data.a;
  return (
    <>
      <section className="kpis">
        <Kpi i={0} ic="building-2" label={t('v2.accounts.kAccounts')} value={a.kpi.accounts} sub={t('v2.accounts.kActive', { n: a.kpi.active })} />
        <Kpi i={1} ic="wallet" label={t('v2.accounts.kMonth')} value={'OMR ' + omr0(a.kpi.month)} />
        <Kpi i={2} ic="file-text" label={t('v2.accounts.kUnbilled')} value={'OMR ' + omr0(a.kpi.unbilled)} />
        <Kpi i={3} ic="calendar" label={t('v2.accounts.kNext')} value={date(nextInvoiceRun())} />
      </section>

      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad"><h2>{t('v2.accounts.title')}</h2><p className="muted small">{t('v2.accounts.sub')}</p><label className="stmonth"><span>{t('v2.accounts.statementMonth')}</span><input type="month" value={month} max={thisMonth()} onChange={e => setMonth(e.target.value)} dir="ltr" /></label></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('v2.accounts.company')}</th><th>{t('v2.accounts.bookers')}</th><th>{t('v2.accounts.billing')}</th><th className="num">{t('v2.accounts.discount')}</th><th className="num">{t('v2.accounts.trips')}</th><th className="num">{t('v2.accounts.month')}</th><th>{t('v2.accounts.credit')}</th><th>{t('col.status')}</th><th></th></tr></thead>
            <tbody>
              {a.list.map(x => (
                <tr key={x.id}>
                  <td><span className="who"><span className="avatar avatar--sm avatar--ink">{initials(x.name)}</span><span><strong>{x.name}</strong><br /><span className="muted small mono" dir="ltr">{x.contact}</span></span></span></td>
                  <td className="small">{(x.bookers || []).map(b => b.name).join(', ') || '—'}</td>
                  <td><span className="tag">{t('v2.accounts.' + x.billing)}</span></td>
                  <td className="num mono">{x.discount}%</td>
                  <td className="num mono">{x.trips}</td>
                  <td className="num mono">{omr(x.monthSpend)}</td>
                  <td><span className="meter" title={`${omr(x.unbilled)} / ${omr(x.creditLimit)}`}><span style={{ '--w': x.usage + '%' }}></span></span><span className="small muted mono"> {omr0(x.creditLimit)}</span></td>
                  <td><LiveSwitch url={'/api/accounts/' + enc(x.id)} checked={x.status === 'active'} on={t('v2.accounts.active')} off={t('v2.accounts.paused')} /></td>
                  <td className="num"><span className="rowacts"><a className="iconbtn" href={statementUrl(x.id)} target="_blank" rel="noopener" aria-label={t('v2.accounts.statement')} title={t('v2.accounts.statement')}><Icon name="file-text" size={16} /></a><EditButton onClick={() => setEdit(x)} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card reveal" style={{ '--d': 3 }}>
        <div className="card__head"><h2>{t('v2.accounts.add')}</h2></div>
        <AddForm url="/api/accounts">{busy => (
          <>
            <AccountFields />
            <div className="f f--end"><button className={'btn btn--ink' + (busy ? ' is-busy' : '')} type="submit"><Icon name="plus" size={16} /><span>{t('v2.accounts.add')}</span></button></div>
          </>
        )}</AddForm>
      </section>

      {edit ? (
        <EditDialog key={edit.id} title={t('v2.accounts.editTitle')} url={'/api/accounts/' + enc(edit.id)} onClose={() => setEdit(null)}
          confirmDelete={t('v2.accounts.confirmDelete', { name: edit.name })} canDelete={!edit.trips} note={edit.trips ? t('v2.accounts.tripsNote', { n: edit.trips }) : ''}>
          <AccountFields v={edit} />
        </EditDialog>
      ) : null}
    </>
  );
}
