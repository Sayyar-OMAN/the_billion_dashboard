/** pages/promos.ejs */
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import LiveSwitch from '../components/LiveSwitch.jsx';
import AddForm from '../components/AddForm.jsx';
import { useI18n } from '../i18n.jsx';
import { usePage } from '../state.jsx';
import { enc } from '../api.js';

export default function Promos() {
  const { t, num, omr } = useI18n();
  const { data } = usePage('/api/promos');
  if (!data) return null;
  const p = data.p;
  return (
    <>
      <section className="kpis kpis--3">
        <Kpi i={0} ic="receipt" label={t('v2.promos.kTotal')} value={p.kpi.total} />
        <Kpi i={1} ic="circle-check" label={t('v2.promos.kActive')} value={p.kpi.active} />
        <Kpi i={2} ic="users" label={t('v2.promos.kRedeemed')} value={num(p.kpi.redeemed, 0)} />
      </section>

      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad"><h2>{t('v2.promos.title')}</h2><p className="muted small">{t('v2.promos.sub')}</p></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('v2.promos.code')}</th><th>{t('v2.promos.discount')}</th><th>{t('v2.promos.applies')}</th><th className="num">{t('v2.promos.used')}</th><th>{t('v2.promos.expires')}</th><th>{t('col.status')}</th><th></th></tr></thead>
            <tbody>
              {p.list.map(x => (
                <tr key={x.code}>
                  <td><span className="code mono">{x.code}</span>{x.note ? <> <span className="muted small">{x.note}</span></> : null}</td>
                  <td className="mono">{x.kind === 'percent' ? x.value + '%' : 'OMR ' + omr(x.value)}</td>
                  <td>{x.appliesTo === 'all' ? t('v2.promos.all') : t('serviceType.' + x.appliesTo)}</td>
                  <td className="num mono">{x.used}{x.maxUses ? ' / ' + x.maxUses : ''}</td>
                  <td className="small">{x.expires || '—'}</td>
                  <td><span className={`pill pill--promo-${x.state}`}><i></i>{t('v2.promos.state.' + x.state)}</span></td>
                  <td><LiveSwitch url={'/api/promos/' + enc(x.code)} checked={x.live} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card reveal" style={{ '--d': 3 }}>
        <div className="card__head"><h2>{t('v2.promos.add')}</h2></div>
        <AddForm url="/api/promos">{busy => (
          <>
            <label className="f"><span>{t('v2.promos.code')}</span><input name="code" required dir="ltr" placeholder="RAMADAN15" style={{ textTransform: 'uppercase' }} /></label>
            <label className="f"><span>{t('v2.promos.type')}</span><select name="kind"><option value="percent">{t('v2.promos.percent')}</option><option value="fixed">{t('v2.promos.fixed')}</option></select></label>
            <label className="f"><span>{t('v2.promos.value')}</span><input name="value" type="number" min="0" step="0.5" required dir="ltr" /></label>
            <label className="f"><span>{t('v2.promos.applies')}</span><select name="appliesTo"><option value="all">{t('v2.promos.all')}</option>{['transfer', 'hourly', 'city', 'rental', 'airport'].map(s => <option key={s} value={s}>{t('serviceType.' + s)}</option>)}</select></label>
            <label className="f"><span>{t('v2.promos.maxUses')}</span><input name="maxUses" type="number" min="0" defaultValue="0" dir="ltr" /></label>
            <label className="f"><span>{t('v2.promos.expires')}</span><input name="expires" type="date" /></label>
            <label className="f"><span>{t('v2.promos.note')}</span><input name="note" /></label>
            <div className="f f--end"><button className={'btn btn--ink' + (busy ? ' is-busy' : '')} type="submit"><Icon name="plus" size={16} /><span>{t('v2.promos.add')}</span></button></div>
          </>
        )}</AddForm>
        <p className="muted small mt8">{t('v2.promos.hint')}</p>
      </section>
    </>
  );
}
