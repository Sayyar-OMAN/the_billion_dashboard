/**
 * Native <dialog class="modal"> wrapper, the yes/no confirm box, the new-booking dialog and small form helpers
 * (partials/foot.ejs dialogs + the modal / form code from public/js/app.js).
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { post } from '../api.js';

/** FormData → plain object (same as Object.fromEntries(new FormData(f))) */
export const formData = f => Object.fromEntries(new FormData(f).entries());

/** required fields: mark the label .is-invalid and focus the first empty one */
export function validate(f) {
  let okAll = true;
  f.querySelectorAll('[required]').forEach(i => {
    const bad = !String(i.value || '').trim();
    i.closest('.f')?.classList.toggle('is-invalid', bad);
    if (bad && okAll) { i.focus(); okAll = false; }
  });
  return okAll;
}

export function Modal({ open, onClose, className = 'modal', children, ...rest }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) { d.returnValue = ''; d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    const h = () => closeRef.current?.(d.returnValue);
    d.addEventListener('close', h);
    return () => d.removeEventListener('close', h);
  }, []);
  return (
    <dialog ref={ref} className={className} onClick={e => { if (e.target === ref.current) ref.current.close(); }} {...rest}>
      {children}
    </dialog>
  );
}

/** modal head with the close (x) button */
export function ModalHead({ title, id, onClose }) {
  const { t } = useI18n();
  return (
    <div className="modal__head"><h2 id={id}>{title}</h2><button className="iconbtn" type="button" onClick={onClose} aria-label={t('common.close')}><Icon name="x" size={18} /></button></div>
  );
}

export function ModalFoot({ onClose, submit, busy }) {
  const { t } = useI18n();
  return (
    <div className="modal__foot"><button className="btn btn--line" type="button" onClick={onClose}>{t('common.cancel')}</button><button className={`btn btn--ink${busy ? ' is-busy' : ''}`} type="submit">{submit || t('common.save')}</button></div>
  );
}

export function FormError({ msg, className = 'form-error' }) {
  return <p className={className} hidden={!msg}>{msg || ''}</p>;
}

/** yes / no box used by cancel booking, pay drivers, verify customer… */
export function ConfirmDialog() {
  const { t } = useI18n();
  const { confirmState, setConfirmState } = useApp();
  const done = rv => { if (confirmState) { confirmState.resolve(rv === 'yes'); setConfirmState(null); } };
  return (
    <Modal open={!!confirmState} onClose={done} className="modal modal--sm">
      <form className="modal__card" method="dialog">
        <p className="confirm__text">{confirmState?.text}</p>
        <div className="modal__foot"><button className="btn btn--line" value="no">{t('common.no')}</button><button className="btn btn--ink" value="yes">{t('common.yes')}</button></div>
      </form>
    </Modal>
  );
}

const SERVICES = ['transfer', 'hourly', 'city', 'airport', 'rental'];
const METHODS = ['card', 'apple_pay', 'visa', 'mastercard', 'cash', 'invoice'];

export function NewBookingDialog({ open, onClose }) {
  const { t, L } = useI18n();
  const { pricing, toast, reload } = useApp();
  const navigate = useNavigate();
  const form = useRef(null);
  const [svc, setSvc] = useState('transfer');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !form.current) return;
    const f = form.current;
    const d = new Date(Date.now() + 4 * 3600e3);
    f.date.value = f.date.value || d.toISOString().slice(0, 10);
    setErr('');
    setTimeout(() => f.name?.focus(), 30);
  }, [open]);

  const vis = { class: svc !== 'rental', car: svc === 'rental', hours: svc === 'hourly', days: svc === 'rental', dropoff: svc !== 'hourly', flight: svc === 'transfer' || svc === 'airport' };

  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget;
    if (!validate(f)) return;
    setBusy(true);
    try {
      const { booking } = await post('/api/bookings', formData(f));
      setBusy(false);
      onClose();
      navigate('/bookings?q=' + encodeURIComponent(booking.ref));
      reload();
      setTimeout(() => toast(t('newBooking.created', { ref: booking.ref })), 300);
    } catch (ex) { setErr(ex.message); setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} aria-labelledby="nb-title">
      <form className="modal__card" noValidate ref={form} onSubmit={submit}>
        <ModalHead id="nb-title" title={t('newBooking.title')} onClose={onClose} />
        <div className="form-grid">
          <label className="f f--full"><span>{t('newBooking.service')}</span>
            <select name="service" value={svc} onChange={e => setSvc(e.target.value)}>
              {SERVICES.map(s => <option key={s} value={s}>{t('serviceType.' + s)}</option>)}
            </select></label>
          <label className="f" hidden={!vis.class}><span>{t('newBooking.class')}</span>
            <select name="classId">{(pricing?.transfer || []).map(c => <option key={c.id} value={c.id}>{L(c.name)} · {c.cars}</option>)}</select></label>
          <label className="f" hidden={!vis.car}><span>{t('newBooking.car')}</span>
            <select name="carId">{(pricing?.rental || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="f" hidden={!vis.hours}><span>{t('newBooking.hours')}</span><input name="hours" type="number" min="1" max="24" defaultValue="4" /></label>
          <label className="f" hidden={!vis.days}><span>{t('newBooking.days')}</span><input name="days" type="number" min="1" max="90" defaultValue="3" /></label>
          <label className="f"><span>{t('newBooking.customerName')}</span><input name="name" required autoComplete="off" /></label>
          <label className="f"><span>{t('newBooking.mobile')}</span><input name="mobile" type="tel" required placeholder="+968" dir="ltr" /></label>
          <label className="f"><span>{t('newBooking.date')}</span><input name="date" type="date" required /></label>
          <label className="f"><span>{t('newBooking.time')}</span><input name="time" type="time" required defaultValue="12:00" step="300" /></label>
          <label className="f f--full"><span>{t('newBooking.pickup')}</span><input name="pickup" required /></label>
          <label className="f" hidden={!vis.dropoff}><span>{t('newBooking.dropoff')}</span><input name="dropoff" /></label>
          <label className="f" hidden={!vis.flight}><span>{t('newBooking.flight')}</span><input name="flight" dir="ltr" placeholder="WY 102" /></label>
          <label className="f"><span>{t('newBooking.method')}</span>
            <select name="method">{METHODS.map(m => <option key={m} value={m}>{t('method.' + m)}</option>)}</select></label>
          <label className="f"><span>{t('newBooking.amount')}</span><input name="amount" type="number" min="0" step="0.5" dir="ltr" /></label>
        </div>
        <FormError msg={err} />
        <ModalFoot onClose={onClose} submit={t('newBooking.create')} busy={busy} />
      </form>
    </Modal>
  );
}
