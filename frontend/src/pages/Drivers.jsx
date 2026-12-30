/** pages/drivers.ejs + add / edit driver, PIN, document review (app.js + v2.js) */
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import Pill from '../components/Pill.jsx';
import { TopActions } from '../components/Layout.jsx';
import { Modal, ModalHead, ModalFoot, FormError, formData, validate } from '../components/Dialogs.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { post, patch, enc } from '../api.js';
import { withBase } from '../base.js';

export const docUrl = (driverId, type) => withBase(`/api/drivers/${enc(driverId)}/documents/${enc(type)}/file`);

function AddDriverDialog({ cars, onClose }) {
  const { t } = useI18n();
  const { reloadWith } = useApp();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget;
    if (!validate(f)) return;
    setBusy(true);
    try { await post('/api/drivers', formData(f)); onClose(); reloadWith('✓'); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose}>
      <form className="modal__card" noValidate onSubmit={submit}>
        <ModalHead title={t('drivers.add')} onClose={onClose} />
        <div className="form-grid">
          <label className="f f--full"><span>{t('drivers.name')}</span><input name="name" required /></label>
          <label className="f"><span>{t('drivers.phone')}</span><input name="phone" type="tel" required placeholder="+968" dir="ltr" /></label>
          <label className="f"><span>{t('drivers.car')}</span><select name="carId"><option value="">—</option>{cars.filter(c => c.use !== 'rental').map(c => <option key={c.id} value={c.id}>{c.model} · {c.plate}</option>)}</select></label>
          <label className="f"><span>{t('v2.drivers.licence')}</span><input name="licenceExpiry" type="date" /></label>
          <label className="f"><span>{t('v2.drivers.permit')}</span><input name="permitExpiry" type="date" /></label>
          <label className="f f--full"><span>{t('v2.drivers.pin')}</span><input name="pin" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} dir="ltr" placeholder="4–6 digits" /></label>
        </div>
        <FormError msg={err} />
        <ModalFoot onClose={onClose} busy={busy} />
      </form>
    </Modal>
  );
}

function EditDriverDialog({ driver: d, cars, onClose }) {
  const { t } = useI18n();
  const { reloadWith } = useApp();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const body = formData(e.currentTarget);
    if (!body.pin) delete body.pin;
    setBusy(true);
    try { await patch('/api/drivers/' + enc(d.id), body); onClose(); reloadWith('✓ ' + body.name); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  }
  const onTrip = d.status === 'on_trip';
  return (
    <Modal open onClose={onClose}>
      <form className="modal__card" noValidate onSubmit={submit}>
        <ModalHead title={t('v2.drivers.edit')} onClose={onClose} />
        <div className="form-grid">
          <label className="f f--full"><span>{t('drivers.name')}</span><input name="name" required defaultValue={d.name} /></label>
          <label className="f"><span>{t('drivers.phone')}</span><input name="phone" type="tel" required dir="ltr" defaultValue={d.phone} /></label>
          <label className="f"><span>{t('drivers.car')}</span><select name="carId" defaultValue={d.carId || ''}><option value="">—</option>{cars.map(c => <option key={c.id} value={c.id}>{c.model} · {c.plate}</option>)}</select></label>
          <label className="f"><span>{t('col.status')}</span>
            {/* a disabled select is not sent, like the old form */}
            <select name="status" defaultValue={onTrip ? 'available' : d.status} disabled={onTrip}><option value="available">{t('driverStatus.available')}</option><option value="off">{t('driverStatus.off')}</option></select></label>
          <label className="f"><span>{t('v2.drivers.licence')}</span><input name="licenceExpiry" type="date" defaultValue={d.licenceExpiry || ''} /></label>
          <label className="f"><span>{t('v2.drivers.permit')}</span><input name="permitExpiry" type="date" defaultValue={d.permitExpiry || ''} /></label>
          <label className="f"><span>{t('v2.drivers.newPin')}</span><input name="pin" inputMode="numeric" maxLength={6} dir="ltr" placeholder="4–6 digits" /></label>
        </div>
        <p className="muted small">{t('v2.drivers.pinHelp')}</p>
        <FormError msg={err} />
        <ModalFoot onClose={onClose} busy={busy} />
      </form>
    </Modal>
  );
}

export default function Drivers() {
  const { t, time, date, initials } = useI18n();
  const { toast, reloadWith } = useApp();
  const { data } = usePage('/api/drivers');
  const [dialog, setDialog] = useState(null); // 'add' | { edit: driver }
  const [busy, setBusy] = useState('');

  const actions = (
    <TopActions>
      <button className="btn btn--ink" type="button" onClick={() => setDialog('add')}><Icon name="plus" size={16} /><span>{t('drivers.add')}</span></button>
    </TopActions>
  );
  if (!data) return actions;
  const { d, cars } = data;

  const pendingDocs = [];
  d.list.forEach(x => Object.keys(x.documents || {}).forEach(k => {
    const doc = x.documents[k];
    if (doc && doc.status === 'pending' && doc.file) pendingDocs.push({ id: x.id, name: x.name, type: k, doc });
  }));

  async function review(p, status) {
    const key = p.id + p.type + status;
    setBusy(key);
    try { await post(`/api/drivers/${enc(p.id)}/documents/${enc(p.type)}`, { status }); reloadWith('✓ ' + p.name); }
    catch (ex) { toast(ex.message, 'error'); }
    setBusy('');
  }

  return (
    <>
      {actions}
      <section className="kpis">
        <Kpi i={0} ic="users" label={t('drivers.total')} value={d.kpi.total} />
        <Kpi i={1} ic="navigation" label={t('drivers.onTrip')} value={d.kpi.onTrip} />
        <Kpi i={2} ic="circle-check" label={t('drivers.available')} value={d.kpi.available} />
        <Kpi i={3} ic="star" label={t('drivers.rating')} value={d.kpi.rating} />
      </section>
      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad"><h2>{t('drivers.all')}</h2><p className="muted small">{t('v2.drivers.appNote')}</p></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('col.driver')}</th><th>{t('col.status')}</th><th>{t('col.car')}</th><th className="num">{t('col.rating')}</th><th className="num">{t('col.trips')}</th><th>{t('col.docs')}</th><th>{t('v2.drivers.app')}</th><th></th></tr></thead>
            <tbody>
              {d.list.map(x => (
                <tr key={x.id}>
                  <td><span className="who"><span className="avatar avatar--sm">{initials(x.name)}</span><span>{x.name}<small dir="ltr">{x.phone}</small></span></span></td>
                  <td><Pill kind="driverStatus" value={x.status} /></td>
                  <td>{x.car ? <span className="who"><img className="thumb" src={withBase(x.car.photo)} alt="" /><span>{x.car.model.replace('Mercedes-Benz ', '')}<small className="mono">{x.car.plate}</small></span></span> : '—'}</td>
                  <td className="num mono">{Number(x.rating || 0).toFixed(1)}</td>
                  <td className="num mono">{x.tripsWeek}</td>
                  <td>{x.docs === 'expiring'
                    ? <span className="warn small"><Icon name="triangle-alert" size={13} />{t('drivers.permit', { days: (x.docNote || '').split(':')[1] })}</span>
                    : <span className="ok small"><Icon name="shield-check" size={13} />{t('drivers.valid')}</span>}</td>
                  <td className="small">
                    {x.hasPin ? t('v2.drivers.pinSet') : t('v2.drivers.pinDefault')}
                    {x.loc ? <><br /><a className="link" href={`https://www.google.com/maps?q=${x.loc.lat},${x.loc.lng}`} target="_blank" rel="noopener noreferrer"><Icon name="map-pin" size={12} />{t('v2.drivers.lastSeen')} {time(x.loc.at)}</a></> : null}
                  </td>
                  <td><button className="iconbtn" type="button" onClick={() => setDialog({ edit: x })} aria-label={t('v2.drivers.edit')} title={t('v2.drivers.edit')}><Icon name="sliders-horizontal" size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {pendingDocs.length ? (
        <section className="card card--flush reveal" style={{ '--d': 3 }}>
          <div className="card__head card__head--pad"><h2>{t('v2.drivers.docsReview')}</h2><p className="muted small">{t('v2.drivers.docsReviewSub')}</p></div>
          <div className="tbl-wrap"><table className="tbl"><tbody>
            {pendingDocs.map(p => (
              <tr key={p.id + p.type}>
                <td><a href={docUrl(p.id, p.type)} target="_blank" rel="noopener noreferrer"><img className="thumb" src={docUrl(p.id, p.type)} alt="" /></a></td>
                <td><strong>{p.name}</strong><small className="muted" style={{ display: 'block' }}>{t('v2.docType.' + p.type)}{p.doc.expiry ? ' · ' + t('v2.drivers.expires') + ' ' + date(p.doc.expiry) : ''}</small></td>
                <td className="small muted">{p.doc.uploadedAt ? `${date(p.doc.uploadedAt)}, ${time(p.doc.uploadedAt)}` : ''}</td>
                <td className="num">
                  <button className={'btn btn--line btn--sm' + (busy === p.id + p.type + 'rejected' ? ' is-busy' : '')} type="button" onClick={() => review(p, 'rejected')}>{t('v2.drivers.reject')}</button>{' '}
                  <button className={'btn btn--ink btn--sm' + (busy === p.id + p.type + 'valid' ? ' is-busy' : '')} type="button" onClick={() => review(p, 'valid')}>{t('v2.drivers.approve')}</button>
                </td>
              </tr>
            ))}
          </tbody></table></div>
        </section>
      ) : null}

      {dialog === 'add' ? <AddDriverDialog cars={cars} onClose={() => setDialog(null)} /> : null}
      {dialog?.edit ? <EditDriverDialog key={dialog.edit.id} driver={dialog.edit} cars={cars} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
