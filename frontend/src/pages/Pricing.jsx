/** pages/pricing.ejs + pricing editor (app.js): inline cells, live / paused switches, unsaved-changes save bar;
 *  "Edit" dialog per class / rental car: name, passengers, bags and photo (saved on its own, the price cells keep their edits) */
import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { EditButton } from '../components/EditDialog.jsx';
import { Modal, ModalHead, ModalFoot, FormError, formData } from '../components/Dialogs.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { put, patch, enc } from '../api.js';
import { pickPhoto } from '../lib/photo.js';

/** photo of a class / rental car: the one uploaded on this page, else the website's stock photo */
const picture = (c, site) => c.photo || (site && c.img ? `${site}/img/${c.img}-sm.webp` : '');

function DetailsDialog({ group, row, site, onClose, onSaved }) {
  const { t, L } = useI18n();
  const { toast } = useApp();
  const two = group === 'transfer';
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState(picture(row, site));
  const [removePhoto, setRemovePhoto] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function choose() {
    try { const d = await pickPhoto(); if (d) { setPhoto(d); setPreview(d); setRemovePhoto(false); } }
    catch (e) { toast(e.message, 'error'); }
  }
  async function submit(e) {
    e.preventDefault();
    const f = formData(e.currentTarget);
    const body = { name: two ? { en: f.nameEn, ar: f.nameAr } : f.name, seats: f.seats, bags: f.bags };
    if (photo) body.photo = photo; else if (removePhoto) body.removePhoto = true;
    setBusy(true); setErr('');
    try { const res = await patch(`/api/pricing/${group}/${enc(row.id)}`, body); onSaved(res.pricing); }
    catch (ex) { setErr(ex.message); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose}>
      <form className="modal__card" noValidate onSubmit={submit}>
        <ModalHead title={two ? `${t('v2.pricingEdit.classTitle')} · ${L(row.name)}` : `${t('v2.pricingEdit.carTitle')} · ${row.name}`} onClose={onClose} />
        <button className="photopick" type="button" onClick={choose}>
          <img alt="" hidden={!preview} src={preview || undefined} />
          <span hidden={!!preview}><Icon name="plus" size={20} /><strong>{t('v2.fleet.addPhoto')}</strong><small>{t('v2.fleet.photoHint')}</small></span>
        </button>
        <p className="small muted">
          {t('v2.pricingEdit.photoHint')}
          {row.photo && !removePhoto && !photo ? <> · <button className="link small" type="button" onClick={() => { setRemovePhoto(true); setPreview(picture({ ...row, photo: '' }, site)); }}>{t('v2.pricingEdit.stockPhoto')}</button></> : null}
        </p>
        <div className="form-grid">
          {two ? <>
            <label className="f"><span>{t('v2.pricingEdit.nameEn')}</span><input name="nameEn" required maxLength={40} dir="ltr" defaultValue={row.name?.en || ''} /></label>
            <label className="f"><span>{t('v2.pricingEdit.nameAr')}</span><input name="nameAr" required maxLength={40} dir="rtl" defaultValue={row.name?.ar || ''} /></label>
          </> : <label className="f f--full"><span>{t('v2.pricingEdit.name')}</span><input name="name" required maxLength={80} dir="ltr" defaultValue={row.name || ''} /></label>}
          <label className="f"><span>{t('v2.pricingEdit.seats')}</span><input name="seats" type="number" min="1" max="20" step="1" required defaultValue={row.seats} /></label>
          <label className="f"><span>{t('v2.pricingEdit.bags')}</span><input name="bags" type="number" min="0" max="20" step="1" required defaultValue={row.bags} /></label>
        </div>
        <FormError msg={err} />
        <ModalFoot onClose={onClose} busy={busy} />
      </form>
    </Modal>
  );
}

// form values as the inputs show them (strings, like value="<%= x.toFixed(3) %>")
const toForm = p => ({
  transfer: p.transfer.map(c => ({ id: c.id, airport: c.airport.toFixed(3), hourly: c.hourly.toFixed(3), perKm: c.perKm.toFixed(3), freeWait: String(c.freeWait) })),
  rental: p.rental.map(c => ({ id: c.id, perDay: c.perDay.toFixed(3), week: c.week.toFixed(3), deposit: String(c.deposit) })),
  airport: p.airport.map(s => ({ id: s.id, price: s.price.toFixed(3), live: !!s.live }))
});

export default function Pricing() {
  const { t, L } = useI18n();
  const { toast, reloadWith, confirm, setPricing, config } = useApp();
  const { data } = usePage('/api/pricing');
  const site = String(config?.websiteUrl || '').replace(/\/+$/, '');
  // names, passengers, bags and photos shown in the tables: from the page data, then from each "Edit" save
  // (kept apart from the price form, so saving a class's details never drops price edits that are not saved yet)
  const [info, setInfo] = useState(null);
  const [edit, setEdit] = useState(null); // { group, row }
  // base = the last saved values (from the server, or from the save response right away);
  // comparing to it — not to the page data, which reloads later — ends the "unsaved" state as soon as a save succeeds
  const [base, setBase] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) { const f = toForm(data.pricing); setBase(f); setForm(f); setInfo(data.pricing); setBusy(false); } }, [data]);
  const initial = base;

  const isDirty = (g, i, k) => form && initial && form[g][i][k] !== initial[g][i][k];
  const dirty = !!form && ['transfer', 'rental', 'airport'].some(g => form[g].some((row, i) => Object.keys(row).some(k => isDirty(g, i, k))));

  // unsaved changes: browser close / reload, and moving to another page inside the app
  useEffect(() => {
    if (!dirty) return;
    const h = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    confirm(t('v2.leave')).then(yes => (yes ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data || !form || !info) return null;
  const p = info;
  const detailsSaved = pricing => { setInfo(pricing); setPricing(pricing); setEdit(null); toast(t('v2.pricingEdit.saved')); };
  const who = (c, title) => (
    <span className="who">{picture(c, site) ? <img className="thumb" src={picture(c, site)} alt="" /> : <span className="thumb" />}<span>{title}<small>{t('v2.pricingEdit.seatsBags', { seats: c.seats, bags: c.bags })}</small></span></span>
  );

  const set = (g, i, k, v) => setForm(f => ({ ...f, [g]: f[g].map((row, j) => (j === i ? { ...row, [k]: v } : row)) }));
  const cell = (g, i, k, step, label, cls = 'cell mono') => (
    <input className={cls + (isDirty(g, i, k) ? ' is-dirty' : '')} name={k} type="number" step={step} min="0" value={form[g][i][k]} onChange={e => set(g, i, k, e.target.value)} aria-label={label} />
  );

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await put('/api/pricing', form);
      if (res.pricing) { setPricing(res.pricing); const f = toForm(res.pricing); setBase(f); setForm(f); }
      else setBase(form); // what was sent is now the saved state
      setBusy(false);
      reloadWith(t('pricing.saved'));
    } catch (ex) { toast(ex.message, 'error'); setBusy(false); }
  }

  // the Edit dialog has its own <form>, so it sits next to the price form, never inside it
  return (
    <>
    <form className="pricing" noValidate onSubmit={save}>
      <section className="card card--flush reveal">
        <div className="card__head card__head--pad"><h2>{t('pricing.transfers')}</h2></div>
        <div className="tbl-wrap">
          <table className="tbl tbl--edit">
            <thead><tr><th>{t('pricing.class')}</th><th>{t('pricing.cars')}</th><th className="num">{t('pricing.airport')}</th><th className="num">{t('pricing.hourly')}</th><th className="num">{t('pricing.perKm')}</th><th className="num">{t('pricing.wait')}</th><th></th></tr></thead>
            <tbody>
              {p.transfer.map((c, i) => (
                <tr key={c.id} data-group="transfer" data-id={c.id}>
                  <td>{who(c, <strong>{L(c.name)}</strong>)}</td><td className="muted">{c.cars}</td>
                  <td className="num">{cell('transfer', i, 'airport', '0.5', `${L(c.name)} ${t('pricing.airport')}`)}</td>
                  <td className="num">{cell('transfer', i, 'hourly', '0.5', `${L(c.name)} ${t('pricing.hourly')}`)}</td>
                  <td className="num">{cell('transfer', i, 'perKm', '0.05', `${L(c.name)} ${t('pricing.perKm')}`)}</td>
                  <td className="num"><span className="cell-unit">{cell('transfer', i, 'freeWait', '5', `${L(c.name)} ${t('pricing.wait')}`, 'cell cell--sm mono')}{t('pricing.min')}</span></td>
                  <td className="num"><EditButton onClick={() => setEdit({ group: 'transfer', row: c })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid2">
        <section className="card card--flush reveal" style={{ '--d': 1 }}>
          <div className="card__head card__head--pad"><h2>{t('pricing.rental')}</h2></div>
          <div className="tbl-wrap">
            <table className="tbl tbl--edit">
              <thead><tr><th>{t('col.car')}</th><th className="num">{t('pricing.perDay')}</th><th className="num">{t('pricing.week')}</th><th className="num">{t('pricing.deposit')}</th><th></th></tr></thead>
              <tbody>
                {p.rental.map((c, i) => (
                  <tr key={c.id} data-group="rental" data-id={c.id}>
                    <td>{who(c, c.name)}</td>
                    <td className="num">{cell('rental', i, 'perDay', '1', `${c.name} ${t('pricing.perDay')}`)}</td>
                    <td className="num">{cell('rental', i, 'week', '1', `${c.name} ${t('pricing.week')}`)}</td>
                    <td className="num">{cell('rental', i, 'deposit', '50', `${c.name} ${t('pricing.deposit')}`)}</td>
                    <td className="num"><EditButton onClick={() => setEdit({ group: 'rental', row: c })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card card--flush reveal" style={{ '--d': 2 }}>
          <div className="card__head card__head--pad"><h2>{t('pricing.airportSvc')}</h2></div>
          <div className="tbl-wrap">
            <table className="tbl tbl--edit">
              <thead><tr><th>{t('col.service')}</th><th className="num">{t('pricing.perPerson')}</th><th>{t('pricing.state')}</th></tr></thead>
              <tbody>
                {p.airport.map((s, i) => (
                  <tr key={s.id} data-group="airport" data-id={s.id}>
                    <td>{L(s.name)}</td>
                    <td className="num">{cell('airport', i, 'price', '1', `${L(s.name)} ${t('pricing.perPerson')}`)}</td>
                    <td><label className="switch"><input type="checkbox" name="live" checked={form.airport[i].live} onChange={e => set('airport', i, 'live', e.target.checked)} /><span className="switch__ui"></span><span className="switch__on">{t('pricing.liveOn')}</span><span className="switch__off">{t('pricing.paused')}</span></label></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className={'savebar' + (dirty ? ' is-on' : '')}>
        <span><Icon name="triangle-alert" size={16} />{t('pricing.unsaved')}</span>
        <div><button className="btn btn--ghost" type="button" onClick={() => setForm(initial)}>{t('pricing.discard')}</button><button className={'btn btn--light' + (busy ? ' is-busy' : '')} type="submit">{t('pricing.save')}</button></div>
      </div>
    </form>
    {edit ? <DetailsDialog key={edit.group + edit.row.id} group={edit.group} row={edit.row} site={site} onClose={() => setEdit(null)} onSaved={detailsSaved} /> : null}
    </>
  );
}
