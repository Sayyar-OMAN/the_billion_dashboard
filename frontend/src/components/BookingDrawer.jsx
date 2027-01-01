/** Booking details drawer (partials/booking-drawer.ejs + drawer code in public/js/app.js) */
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Pill from './Pill.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { get, post, patch, enc } from '../api.js';
import { withBase } from '../base.js';
import { rankDrivers, whereText, statusKey, blocked, blockedText } from '../lib/drivers.js';
import TripMap from './TripMap.jsx';

const STEPS = ['accepted', 'on_way', 'arrived', 'on_board', 'completed'];
const mapUrl = g => g.url || `https://www.google.com/maps?q=${g.lat},${g.lng}`;

export default function BookingDrawer() {
  const { t, lang, day, time, omr, initials, serviceLabel } = useI18n();
  const { drawerRef, drawerTick, closeBooking, toast, reloadWith, confirm, config } = useApp();
  const site = String(config?.websiteUrl || '').replace(/\/+$/, '');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const closeBtn = useRef(null);
  const sel = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => {
    if (!drawerRef) { setOpen(false); return; }
    let live = true;
    lastFocus.current = document.activeElement;
    get('/api/bookings/' + enc(drawerRef)).then(d => {
      if (!live) return;
      setData(d); setBusy(''); setOpen(true);
      setTimeout(() => closeBtn.current?.focus(), 50);
    }, e => { if (live) { if (e.status !== 401) toast(e.message || t('common.error'), 'error'); closeBooking(); } });
    return () => { live = false; };
  }, [drawerRef, drawerTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { closeBooking(); lastFocus.current?.focus?.(); };
  useEffect(() => {
    if (!open) return;
    const k = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const b = data?.b, car = data?.car;
  const drivers = b ? rankDrivers((data?.drivers || []).filter(d => d.id !== b.driverId), b) : [];
  // the driver can be changed or removed until the trip starts
  const canChange = !!(b && b.driver && ['assigned', 'confirmed'].includes(b.status) && (!b.tripStep || b.tripStep === 'accepted'));
  const [changing, setChanging] = useState(false);
  useEffect(() => setChanging(false), [b?.ref, b?.driverId]);

  async function assign() {
    setBusy('assign');
    const name = (drivers.find(d => d.id === sel.current.value) || {}).name || '';
    try { await post('/api/assign', { ref: b.ref, driverId: sel.current.value }); close(); reloadWith(`${b.ref} → ${name}`); }
    catch (err) { toast(err.message, 'error'); setBusy(''); }
  }
  async function setStatus(status, confirmText) {
    if (confirmText && !(await confirm(confirmText))) return;
    setBusy(status);
    try { await patch('/api/bookings/' + enc(b.ref), { status }); close(); reloadWith(`${b.ref} ✓`); }
    catch (err) { toast(err.message, 'error'); setBusy(''); }
  }
  const bz = k => (busy === k ? ' is-busy' : '');

  const done = b && ['completed', 'cancelled'].includes(b.status);
  const tt = b?.tripTimes || {};

  return (
    <div className={'drawer' + (open ? ' is-open' : '')} aria-hidden={open ? 'false' : 'true'}>
      <div className="drawer__scrim" onClick={close}></div>
      <aside className="drawer__panel" role="dialog" aria-modal="true" aria-label={t('col.booking')}>
        {b && (
          <div className="dr" data-booking={b.ref}>
            <div className="dr__head">
              <div>
                <p className="eyebrow">{serviceLabel(b)}{b.vehicle ? <> · {b.vehicle}</> : null}</p>
                <h2 className="mono">{b.ref}</h2>
              </div>
              <div className="dr__headend"><Pill kind="status" value={b.status} /><button ref={closeBtn} className="iconbtn" type="button" onClick={close} aria-label={t('common.close')}><Icon name="x" size={18} /></button></div>
            </div>

            <section className="dr__sec">
              <h3>{t('drawer.trip')}</h3>
              <ol className="route">
                <li><span className="dot"></span><span>{b.pickup || '—'}</span></li>
                {b.dropoff ? <li><span className="dot dot--sq"></span><span>{b.dropoff}</span></li> : null}
              </ol>
              <p className="meta">
                <span><Icon name="calendar" size={14} />{day(b.pickupAt)}, <span className="mono">{time(b.pickupAt)}</span></span>
                {b.flight ? <span><Icon name="plane" size={14} /><span className="mono">{b.flight}</span></span> : null}
                {b.hours ? <span><Icon name="hourglass" size={14} />{t('drawer.hours', { n: b.hours })}</span> : null}
                {b.days ? <span><Icon name="key-round" size={14} />{t('drawer.days', { n: b.days })}</span> : null}
              </p>
              {(b.pickupGeo || b.dropoffGeo) && config?.googleMapsKey ? (
                <TripMap key={b.ref} apiKey={config.googleMapsKey} pickup={b.pickupGeo} dropoff={b.dropoffGeo}
                  car={b.status === 'on_way' && b.driver?.loc ? { lat: b.driver.loc.lat, lng: b.driver.loc.lng } : null} />
              ) : null}
              {!b.pickupGeo && !b.dropoffGeo && b.needsDriver ? <p className="meta muted">{t('v2.near.noPoint')}</p> : null}
              {(b.pickupGeo || b.dropoffGeo) && !config?.googleMapsKey ? (
                <p className="meta">
                  {b.pickupGeo ? <a className="link" href={mapUrl(b.pickupGeo)} target="_blank" rel="noopener noreferrer"><Icon name="map-pin" size={14} />{t('v2.drawer.pickupMap')}</a> : null}
                  {b.dropoffGeo ? <a className="link" href={mapUrl(b.dropoffGeo)} target="_blank" rel="noopener noreferrer"><Icon name="map-pin" size={14} />{t('v2.drawer.dropoffMap')}</a> : null}
                </p>
              ) : null}
              {b.notes ? <p className="note"><strong>{t('drawer.notes')}:</strong> {b.notes}</p> : null}
            </section>

            <section className="dr__sec">
              <h3>{t('drawer.customer')}</h3>
              <div className="person">
                <span className="avatar">{initials(b.customer && b.customer.name)}</span>
                <div><strong>{b.customer ? b.customer.name : '—'}</strong><small dir="ltr">{b.customer ? b.customer.mobile : ''}</small></div>
                {b.customer ? <a className="btn btn--line btn--sm" href={'tel:' + String(b.customer.mobile || '').replace(/\s/g, '')}><Icon name="phone" size={14} />{t('drawer.call')}</a> : null}
              </div>
              <p className="meta"><span>{t('custType.' + (b.customer ? b.customer.type : 'guest'))}</span><span>{t('drawer.source')}: {b.source}</span></p>
            </section>

            {b.needsDriver ? (
              <section className="dr__sec">
                <h3>{t('col.driver')}</h3>
                {b.driver ? (
                  <>
                    <div className="person">
                      <span className="avatar avatar--ink">{initials(b.driver.name)}</span>
                      <div><strong>{b.driver.name}</strong><small dir="ltr">{b.driver.phone}</small></div>
                      <span className="rating"><Icon name="star" size={13} />{Number(b.driver.rating || 0).toFixed(1)}</span>
                    </div>
                    {car ? <div className="drcar"><img src={withBase(car.photo)} alt="" /><div><strong>{car.model}</strong><small className="mono">{car.plate}</small></div></div> : null}
                    {b.driver.loc && b.status === 'on_way' ? (
                      <p className="meta"><a className="link" href={`https://www.google.com/maps?q=${b.driver.loc.lat},${b.driver.loc.lng}`} target="_blank" rel="noopener noreferrer"><Icon name="navigation" size={14} />{t('v2.drawer.liveLocation')} · {time(b.driver.loc.at)}</a></p>
                    ) : null}
                    {canChange && !changing ? (
                      <div className="drv-actions">
                        <button className="btn btn--line btn--sm" type="button" onClick={() => setChanging(true)}><Icon name="refresh-cw" size={14} />{t('v2.drawer.changeDriver')}</button>
                        <button className={'btn btn--line btn--sm' + bz('awaiting')} type="button" onClick={() => setStatus('awaiting', t('v2.drawer.confirmRemove'))}><Icon name="x" size={14} />{t('v2.drawer.removeDriver')}</button>
                      </div>
                    ) : null}
                    {canChange && changing ? (
                      drivers.length ? (
                        <div className="assignrow" style={{ marginTop: 10 }}>
                          <select ref={sel} key={b.ref + 'chg'} aria-label={t('drawer.choose')}>
                            {drivers.map(d => { const no = blocked(d, b); return <option key={d.id} value={d.id} disabled={!!no}>{d.name} · {no ? blockedText(t, no) : `${t('v2.near.' + statusKey(d.status))}${d.car ? ' · ' + d.car.model.replace('Mercedes-Benz ', '') : ''} · ${whereText(t, d, b)}`}</option>; })}
                          </select>
                          <button className={'btn btn--ink' + bz('assign')} type="button" onClick={assign}>{t('v2.drawer.changeTo')}</button>
                        </div>
                      ) : <p className="muted">{t('dispatch.noDrivers')}</p>
                    ) : null}
                    {Object.keys(tt).length ? (
                      <ol className="steps2">
                        {STEPS.map(s => <li key={s} className={tt[s] ? 'is-done' : ''}><span>{t('v2.steps.' + s)}</span><span className="mono small">{tt[s] ? time(tt[s]) : '—'}</span></li>)}
                      </ol>
                    ) : null}
                  </>
                ) : !done ? (
                  drivers.length ? (
                    <div className="assignrow">
                      <select ref={sel} key={b.ref} aria-label={t('drawer.choose')}>
                        {drivers.map(d => { const no = blocked(d, b); return <option key={d.id} value={d.id} disabled={!!no}>{d.name} · {no ? blockedText(t, no) : `${t('v2.near.' + statusKey(d.status))}${d.car ? ' · ' + d.car.model.replace('Mercedes-Benz ', '') : ''} · ${whereText(t, d, b)}`}</option>; })}
                      </select>
                      <button className={'btn btn--ink' + bz('assign')} type="button" onClick={assign}>{t('drawer.assign')}</button>
                    </div>
                  ) : <p className="muted">{t('dispatch.noDrivers')}</p>
                ) : <p className="muted">—</p>}
              </section>
            ) : null}

            <section className="dr__sec">
              <h3>{t('drawer.payment')}</h3>
              <div className="lines">
                <div><span>{t('col.method')}</span><span>{t('method.' + b.method)}{b.card ? ' •• ' + b.card : ''}</span></div>
                <div><span>{t('col.payment')}</span><span><Pill kind="pay" value={b.payStatus} /></span></div>
                {b.refund ? <div><span>{t('payments.refund')}</span><span className="mono">{omr(b.refund)}</span></div> : null}
                <div className="total"><span>{t('col.amount')}</span><strong className="mono">OMR {omr(b.amount)}</strong></div>
              </div>
              {site ? <a className="btn btn--line btn--sm dr__pdf" href={site + '/api/pay/' + enc(b.ref) + '/receipt.pdf?lang=' + lang} target="_blank" rel="noopener"><Icon name="file-text" size={14} />{t(b.payStatus === 'paid' ? 'drawer.receipt' : 'drawer.invoice')}</a> : null}
            </section>

            <section className="dr__sec" data-notices>
              <h3>{t('drawer.messages')}</h3>
              {data.notices?.length ? (
                <ul className="notices">
                  {data.notices.map((n, i) => {
                    const r = n.result || {};
                    const chans = ['email', 'push', 'whatsapp'].filter(k => r[k] && r[k] !== 'no template');
                    const word = v => { const k = String(v).startsWith('sent') ? 'sent' : ['no device', 'not set up', 'no address', 'dry-run', 'device gone'].includes(v) ? (v === 'device gone' ? 'no device' : v) : 'failed'; return t('drawer.res.' + k); };
                    return (
                      <li key={i} className={r.skipped ? 'is-skipped' : ''}>
                        <div className="notices__what">
                          <strong>{t('drawer.ev.' + n.event)}</strong>
                          <span className="muted">{n.to === 'customer' ? t('drawer.msgCustomer') : `${t('drawer.msgDriver')}${n.driver ? ' · ' + n.driver : ''}`} · {day(n.at)} {time(n.at)}</span>
                        </div>
                        <div className="notices__how">
                          {r.skipped ? <span className="muted">{t('drawer.res.' + (r.skipped === 'accepted in the app' ? 'accepted' : r.skipped === 'account closed' ? 'closed' : 'skipped'))}</span> : chans.map(k => (
                            <span key={k} className={'nchip ' + (String(r[k]).startsWith('sent') || r[k] === 'dry-run' ? 'nchip--ok' : 'nchip--off')} title={String(r[k])}>{t('drawer.ch.' + k)}: {word(r[k])}</span>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="muted">{t('drawer.noMessages')}</p>}
            </section>

            {!done ? (
              <div className="dr__actions">
                {b.status !== 'on_way' && (b.driver || !b.needsDriver) ? (
                  <button className={'btn btn--line' + bz('on_way')} type="button" onClick={() => setStatus('on_way')}><Icon name="navigation" size={15} />{t('drawer.markOnWay')}</button>
                ) : null}
                {b.driver || !b.needsDriver ? (
                  <button className={'btn btn--line' + bz('completed')} type="button" onClick={() => setStatus('completed', t('v2.drawer.confirmDone'))}><Icon name="circle-check" size={15} />{t('drawer.markDone')}</button>
                ) : null}
                <button className={'btn btn--danger' + bz('cancelled')} type="button" onClick={() => setStatus('cancelled', t('drawer.confirmCancel'))}><Icon name="circle-x" size={15} />{t('drawer.cancel')}</button>
              </div>
            ) : null}
          </div>
        )}
      </aside>
    </div>
  );
}
