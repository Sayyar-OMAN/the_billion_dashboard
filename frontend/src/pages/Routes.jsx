/** pages/routes.ejs + km → class prices / drive time helper (v2.js) */
import { useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import LiveSwitch from '../components/LiveSwitch.jsx';
import AddForm from '../components/AddForm.jsx';
import EditDialog, { EditButton } from '../components/EditDialog.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { enc } from '../api.js';

/** v = the route being edited: its values in the fields, and the prices / time stay as they are when the distance changes */
function RouteFields({ transfer, busy, v }) {
  const { t, L } = useI18n();
  const touched = useRef(v ? Object.fromEntries([...transfer.map(c => [c.id, true]), ['hours', true]]) : {});
  const box = useRef(null);
  // distance typed → class prices (km × per-km rate, rounded up) and drive time (95 km/h), unless changed by hand
  const onKm = e => {
    const k = +e.target.value || 0;
    const f = box.current.closest('form');
    transfer.forEach(c => { if (!touched.current[c.id]) f.elements[c.id].value = k ? Math.ceil(k * c.perKm) : ''; });
    if (!touched.current.hours) f.elements.hours.value = k ? Math.round((k / 95) * 10) / 10 : '';
  };
  const touch = name => () => { touched.current[name] = true; };
  return (
    <>
      <label className="f" ref={box}><span>{t('v2.routes.from')}</span><input name="from" defaultValue={v ? v.from : 'Muscat'} required /></label>
      <label className="f"><span>{t('v2.routes.to')}</span><input name="to" required placeholder="Ibri" defaultValue={v?.to} /></label>
      <label className="f"><span>{t('v2.routes.km')}</span><input name="km" type="number" min="1" required dir="ltr" onInput={onKm} defaultValue={v?.km} /></label>
      <label className="f"><span>{t('v2.routes.time')}</span><input name="hours" type="number" min="0" step="0.1" dir="ltr" onInput={touch('hours')} defaultValue={v?.hours} /></label>
      {transfer.map(c => (
        <label key={c.id} className="f"><span>{L(c.name)} (OMR)</span><input name={c.id} type="number" min="0" step="0.5" required dir="ltr" onInput={touch(c.id)} defaultValue={v ? (v.prices || {})[c.id] ?? '' : undefined} /></label>
      ))}
      {v ? null : <div className="f f--end"><button className={'btn btn--ink' + (busy ? ' is-busy' : '')} type="submit"><Icon name="plus" size={16} /><span>{t('v2.routes.add')}</span></button></div>}
    </>
  );
}

export default function Routes() {
  const { t, L, omr, omr0, dir } = useI18n();
  const { pricing } = useApp();
  const { data } = usePage('/api/routes');
  const [edit, setEdit] = useState(null);
  if (!data || !pricing) return null;
  const r = data.r;
  const transfer = pricing.transfer;
  return (
    <>
      <section className="kpis">
        <Kpi i={0} ic="navigation" label={t('v2.routes.kRoutes')} value={r.kpi.routes} sub={t('v2.routes.kLive', { n: r.kpi.live })} />
        <Kpi i={1} ic="route" label={t('v2.routes.kTrips')} value={r.kpi.trips} />
        <Kpi i={2} ic="wallet" label={t('v2.routes.kRevenue')} value={'OMR ' + omr0(r.kpi.revenue)} />
        <Kpi i={3} ic="clock" label={t('pricing.perKm')} value={transfer.map(c => c.perKm.toFixed(2)).join(' · ')} sub={transfer.map(c => L(c.name)).join(' · ')} />
      </section>

      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad"><h2>{t('v2.routes.title')}</h2><p className="muted small">{t('v2.routes.sub')}</p></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('v2.routes.route')}</th><th className="num">{t('v2.routes.km')}</th><th className="num">{t('v2.routes.time')}</th>
              {transfer.map(c => <th key={c.id} className="num">{L(c.name)}</th>)}
              <th className="num">{t('v2.routes.trips')}</th><th>{t('pricing.state')}</th><th></th></tr></thead>
            <tbody>
              {r.list.map(x => (
                <tr key={x.id}>
                  <td><strong>{x.from}</strong> <span className="muted">{dir === 'rtl' ? '←' : '→'}</span> <strong>{x.to}</strong></td>
                  <td className="num mono">{x.km}</td>
                  <td className="num mono">{x.hours} h</td>
                  {transfer.map(c => <td key={c.id} className="num mono">{omr((x.prices || {})[c.id] || 0)}</td>)}
                  <td className="num mono">{x.trips}</td>
                  <td><LiveSwitch url={'/api/routes/' + enc(x.id)} checked={x.live} on={t('pricing.liveOn')} off={t('pricing.paused')} /></td>
                  <td className="num"><EditButton onClick={() => setEdit(x)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card reveal" style={{ '--d': 3 }}>
        <div className="card__head"><h2>{t('v2.routes.add')}</h2></div>
        <AddForm url="/api/routes">{busy => <RouteFields transfer={transfer} busy={busy} />}</AddForm>
        <p className="muted small mt8">{t('v2.routes.hint')}</p>
      </section>

      {edit ? (
        <EditDialog key={edit.id} title={t('v2.routes.editTitle')} url={'/api/routes/' + enc(edit.id)} onClose={() => setEdit(null)}
          confirmDelete={t('v2.routes.confirmDelete', { route: `${edit.from} ${dir === 'rtl' ? '←' : '→'} ${edit.to}` })}>
          <RouteFields transfer={transfer} v={edit} />
        </EditDialog>
      ) : null}
    </>
  );
}
