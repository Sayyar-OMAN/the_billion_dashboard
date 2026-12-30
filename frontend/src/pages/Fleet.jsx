/** pages/fleet.ejs + fleet code (app.js: filter, status) + car dialogs and photos (v2.js) */
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import Pill from '../components/Pill.jsx';
import { TopActions } from '../components/Layout.jsx';
import { Modal, ModalHead, ModalFoot, FormError, formData } from '../components/Dialogs.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { post, patch, enc } from '../api.js';
import { withBase } from '../base.js';
import { pickPhoto } from '../lib/photo.js';

const USES = ['first', 'business', 'van', 'rental'];
const STATUSES = ['available', 'in_use', 'maintenance'];

function CarDialog({ mode, car, onClose }) {
  const { t } = useI18n();
  const { toast, reloadWith } = useApp();
  const isNew = mode === 'new';
  const [photo, setPhoto] = useState(null);           // new data URL
  const [preview, setPreview] = useState(isNew ? '' : withBase(car.photo || ''));
  const [removePhoto, setRemovePhoto] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function choose() {
    try { const d = await pickPhoto(); if (d) { setPhoto(d); setPreview(d); setRemovePhoto(false); } }
    catch (e) { toast(e.message, 'error'); }
  }
  async function submit(e) {
    e.preventDefault();
    const body = formData(e.currentTarget);
    if (!body.model?.trim() || !body.plate?.trim()) { setErr('Model and plate are required'); return; }
    if (photo) body.photo = photo; else if (removePhoto) body.removePhoto = true;
    setBusy(true);
    try {
      if (isNew) await post('/api/cars', body);
      else await patch('/api/cars/' + enc(car.id), body);
      onClose(); reloadWith('✓ ' + body.model);
    } catch (ex) { setErr(ex.message); setBusy(false); }
  }
  const v = isNew ? { year: 2025, km: 0, seats: 3 } : car;
  // an uploaded photo (not one of the stock photos in /img/cars) can be removed → the stock photo comes back
  const hasCustom = !isNew && !!car.photo && !car.photo.startsWith('/img/cars/');
  return (
    <Modal open onClose={onClose}>
      <form className="modal__card" noValidate onSubmit={submit}>
        <ModalHead title={isNew ? t('fleet.add') : t('v2.fleet.edit')} onClose={onClose} />
        <button className="photopick" type="button" onClick={choose}>
          <img alt="" hidden={!preview} src={preview || undefined} />
          <span hidden={!!preview}><Icon name="plus" size={20} /><strong>{t('v2.fleet.addPhoto')}</strong><small>{t('v2.fleet.photoHint')}</small></span>
        </button>
        {hasCustom && !removePhoto && !photo ? (
          <p className="small"><button className="link small" type="button" onClick={() => { setRemovePhoto(true); setPreview(''); }}>{t('v2.fleet.removePhoto')}</button></p>
        ) : null}
        <div className="form-grid">
          <label className="f f--full"><span>{t('fleet.model')}</span><input name="model" required placeholder={isNew ? 'Mercedes-Benz S 580' : undefined} defaultValue={v.model || ''} /></label>
          <label className="f"><span>{t('fleet.use')}</span><select name="use" defaultValue={v.use || 'first'}>{USES.map(u => <option key={u} value={u}>{t('use.' + u)}</option>)}</select></label>
          <label className="f"><span>{t('col.plate')}</span><input name="plate" required dir="ltr" defaultValue={v.plate || ''} /></label>
          <label className="f"><span>{t('fleet.year')}</span><input name="year" type="number" min="1990" defaultValue={v.year ?? ''} /></label>
          <label className="f"><span>{t('fleet.mileage')}</span><input name="km" type="number" min="0" defaultValue={v.km ?? ''} /></label>
          <label className="f"><span>{t('v2.fleet.color')}</span><input name="color" placeholder={isNew ? 'Black' : undefined} defaultValue={v.color || ''} /></label>
          <label className="f"><span>{t('v2.fleet.seats')}</span><input name="seats" type="number" min="1" max="12" defaultValue={v.seats ?? ''} /></label>
          {!isNew ? <label className="f f--full"><span>{t('v2.fleet.serviceDue')}</span><input name="serviceDueKm" type="number" min="0" defaultValue={v.serviceDueKm ?? ''} /></label> : null}
        </div>
        <FormError msg={err} />
        <ModalFoot onClose={onClose} busy={busy} />
      </form>
    </Modal>
  );
}

function PlanDialog({ cars, onClose }) {
  const { t, num } = useI18n();
  const rows = cars.slice().sort((a, b) => (a.serviceNote ? -1e9 : a.serviceDueKm - a.km) - (b.serviceNote ? -1e9 : b.serviceDueKm - b.km));
  return (
    <Modal open onClose={onClose}>
      <div className="modal__card">
        <ModalHead title={t('fleet.planTitle')} onClose={onClose} />
        <table className="tbl tbl--compact">
          <thead><tr><th>{t('col.car')}</th><th>{t('col.plate')}</th><th className="num">{t('fleet.mileage')}</th><th></th></tr></thead>
          <tbody>
            {rows.map(c => {
              const left = c.serviceDueKm - c.km;
              return <tr key={c.id}><td><span className="who"><img className="thumb" src={withBase(c.photo)} alt="" />{c.model}</span></td><td className="mono">{c.plate}</td><td className="num mono">{num(c.km, 0)}</td><td className={(c.serviceNote || left < 500 ? 'warn' : 'muted') + ' small'}>{c.serviceNote ? t('fleet.serviceToday') : t('fleet.kmLeft', { km: num(left, 0) })}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export default function Fleet() {
  const { t, num, shortName } = useI18n();
  const { toast, reloadWith } = useApp();
  const { data } = usePage('/api/fleet');
  const [filter, setFilter] = useState('all');
  const [dialog, setDialog] = useState(null); // 'plan' | 'car' | { edit: car }
  const [photoBusy, setPhotoBusy] = useState('');

  const actions = (
    <TopActions>
      <button className="btn btn--line" type="button" onClick={() => setDialog('plan')}><Icon name="wrench" size={16} /><span>{t('fleet.plan')}</span></button>
      <button className="btn btn--ink" type="button" onClick={() => setDialog('car')}><Icon name="plus" size={16} /><span>{t('fleet.add')}</span></button>
    </TopActions>
  );
  if (!data) return actions;
  const f = data.f;

  async function setStatus(c, status) {
    try { await patch('/api/cars/' + enc(c.id), { status }); reloadWith('✓ ' + c.model); }
    catch (err) { toast(err.message, 'error'); }
  }
  async function changePhoto(c) {
    let d;
    try { d = await pickPhoto(); } catch (e) { toast(e.message, 'error'); return; }
    if (!d) return;
    setPhotoBusy(c.id);
    try { await patch('/api/cars/' + enc(c.id), { photo: d }); reloadWith('✓'); }
    catch (e) { toast(e.message, 'error'); }
    setPhotoBusy('');
  }

  return (
    <>
      {actions}
      <section className="kpis">
        <Kpi i={0} ic="car" label={t('fleet.total')} value={f.kpi.total} />
        <Kpi i={1} ic="circle-check" label={t('fleet.available')} value={f.kpi.available} />
        <Kpi i={2} ic="navigation" label={t('fleet.in_use')} value={f.kpi.in_use} />
        <Kpi i={3} ic="wrench" label={t('fleet.maintenance')} value={f.kpi.maintenance} />
      </section>
      <div className="toolbar reveal">
        <nav className="tabs">
          {['all', ...STATUSES].map(s => <button key={s} type="button" className={filter === s ? 'is-on' : ''} onClick={() => setFilter(s)}>{s === 'all' ? t('bookings.tabs.all') : t('carStatus.' + s)}</button>)}
        </nav>
      </div>
      <section className="cars">
        {f.cars.map((c, i) => {
          const left = c.serviceDueKm - c.km;
          return (
            <article key={c.id} className={'carcard card reveal' + (filter !== 'all' && c.status !== filter ? ' is-hidden' : '')} style={{ '--d': i % 6 }} data-status={c.status}>
              <div className="carcard__img">
                <img src={withBase(c.photo)} alt={c.model} loading="lazy" />
                <button className={'carcard__photo' + (photoBusy === c.id ? ' is-busy' : '')} type="button" onClick={() => changePhoto(c)} aria-label={t('v2.fleet.changePhoto')}><Icon name="plus" size={14} /><span>{t('v2.fleet.changePhoto')}</span></button>
              </div>
              <div className="carcard__head">
                <div><h3>{c.model}</h3><p className="muted small">{t('use.' + c.use)} · {c.year}{c.color ? ' · ' + c.color : ''}</p></div>
                <Pill kind="carStatus" value={c.status} />
              </div>
              <div className="carcard__meta">
                <span className="plate mono">{c.plate}</span>
                <span className="mono small">{num(c.km, 0)} {t('fleet.km')}</span>
                {c.driver ? <span className="small"><Icon name="user" size={13} />{shortName(c.driver.name)}</span> : null}
              </div>
              <div className="carcard__foot">
                <span className={'small ' + (c.serviceNote === 'service_today' || left < 500 ? 'warn' : 'muted')}><Icon name="wrench" size={13} />{c.serviceNote === 'service_today' ? t('fleet.serviceToday') : t('fleet.serviceAt', { km: num(c.serviceDueKm, 0) })}</span>
                <span className="carcard__tools">
                  <select className="mini" value={c.status} onChange={e => setStatus(c, e.target.value)} aria-label={t('fleet.setStatus')}>
                    {STATUSES.map(s => <option key={s} value={s}>{t('carStatus.' + s)}</option>)}
                  </select>
                  <button className="iconbtn" type="button" onClick={() => setDialog({ edit: c })} aria-label={t('v2.fleet.edit')} title={t('v2.fleet.edit')}><Icon name="sliders-horizontal" size={16} /></button>
                </span>
              </div>
            </article>
          );
        })}
      </section>

      {dialog === 'car' ? <CarDialog mode="new" onClose={() => setDialog(null)} /> : null}
      {dialog?.edit ? <CarDialog key={dialog.edit.id} mode="edit" car={dialog.edit} onClose={() => setDialog(null)} /> : null}
      {dialog === 'plan' ? <PlanDialog cars={f.cars} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
