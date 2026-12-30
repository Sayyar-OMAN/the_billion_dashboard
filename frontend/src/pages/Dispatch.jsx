/** pages/dispatch.ejs + dispatch code (app.js) + Google map (maps.js) */
import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Pill from '../components/Pill.jsx';
import { TopActions } from '../components/Layout.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { post } from '../api.js';

/* ---------- Google Maps JS (only when the backend gives a browser key) ---------- */
let gmapsPromise = null;
function loadGoogleMaps(key, lang) {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (gmapsPromise) return gmapsPromise;
  gmapsPromise = new Promise((resolve, reject) => {
    window.__tbInitMap = () => resolve(window.google.maps);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=__tbInitMap&loading=async&language=${lang === 'ar' ? 'ar' : 'en'}&region=OM`;
    s.async = true;
    s.onerror = () => { gmapsPromise = null; reject(new Error('load')); };
    document.head.appendChild(s);
  });
  return gmapsPromise;
}

function GoogleMap({ apiKey, lang, center, jobs, drivers, selected }) {
  const el = useRef(null);
  const map = useRef(null);
  const markers = useRef(new Map());
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    loadGoogleMaps(apiKey, lang).then(g => {
      if (gone || !el.current) return;
      const m = new g.Map(el.current, {
        center: center || { lat: 23.588, lng: 58.3829 }, zoom: 11, disableDefaultUI: true, zoomControl: true, clickableIcons: false,
        styles: [
          { elementType: 'geometry', stylers: [{ color: '#f3f1ec' }] },
          { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dfe6ea' }] },
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
          { elementType: 'labels.text.fill', stylers: [{ color: '#666665' }] }
        ]
      });
      map.current = m;
      const bounds = new g.LatLngBounds();
      const pin = (fill, big) => ({ path: g.SymbolPath.CIRCLE, scale: big ? 9 : 7, fillColor: fill, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 });
      markers.current = new Map();
      jobs.forEach(j => {
        const mk = new g.Marker({ map: m, position: { lat: j.lat, lng: j.lng }, title: `${j.ref} · ${j.label}`, icon: pin('#B39670', true) });
        markers.current.set(j.ref, mk); bounds.extend(mk.getPosition());
      });
      drivers.forEach(d => {
        const mk = new g.Marker({ map: m, position: { lat: d.lat, lng: d.lng }, title: d.name, icon: pin('#0F1319') });
        bounds.extend(mk.getPosition());
      });
      if (!bounds.isEmpty()) {
        m.fitBounds(bounds, 48);
        g.event.addListenerOnce(m, 'idle', () => { if (m.getZoom() > 14) m.setZoom(14); });
      }
    }, () => !gone && setFailed(true));
    return () => { gone = true; markers.current.forEach(mk => mk.setMap(null)); };
  }, [apiKey, lang, JSON.stringify(jobs), JSON.stringify(drivers)]); // eslint-disable-line react-hooks/exhaustive-deps

  // selecting a job in the list moves the map to its pickup
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const g = window.google?.maps, m = map.current, mk = markers.current.get(selected);
    if (g && m && mk) { m.panTo(mk.getPosition()); m.setZoom(14); mk.setAnimation(g.Animation.BOUNCE); setTimeout(() => mk.setAnimation(null), 1400); }
  }, [selected]);

  return <div className="gmap" ref={el}>{failed ? 'Google Maps could not be loaded. Check the API key.' : null}</div>;
}

function DrawnMap() {
  return (
    <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g stroke="#E4E4E2" strokeWidth="16" fill="none"><path d="M-10 60 H420" /><path d="M90 -10 V240" /><path d="M-10 160 C120 140 220 190 420 150" /><path d="M300 -10 L270 240" /></g>
      <g stroke="#EFEEEC" strokeWidth="6" fill="none"><path d="M-10 110 H420" /><path d="M180 -10 V240" /><path d="M-10 205 H420" /></g>
      <path className="map__route" d="M90 230 V160 C140 150 200 165 262 152 L276 20" stroke="#0F1319" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="translate(240 155)"><circle r="16" fill="#0F1319" /><path d="M0 -8 L6 6 L0 3 L-6 6 Z" fill="#fff" /></g>
    </svg>
  );
}

export default function Dispatch() {
  const { t, L, lang, day, time, omr, initials, serviceLabel } = useI18n();
  const { config, pricing, toast, reloadWith } = useApp();
  const { data } = usePage('/api/dispatch');
  const [selRef, setSelRef] = useState(null);
  const [busy, setBusy] = useState('');
  const [leaving, setLeaving] = useState(null); // { ref, driverId }
  const [autoBusy, setAutoBusy] = useState(false);

  const d = data?.d;
  // keep the selected booking if it is still waiting, otherwise the first one
  const selected = d && (d.waiting.find(b => b.ref === selRef) || d.waiting[0]) || null;
  useEffect(() => { setLeaving(null); setBusy(''); }, [data]);

  async function autoAssign() {
    setAutoBusy(true);
    try { const { assigned } = await post('/api/auto-assign', {}); reloadWith(assigned.length ? t('dispatch.autoDone', { n: assigned.length }) : t('dispatch.empty')); }
    catch (err) { toast(err.message, 'error'); }
    setAutoBusy(false);
  }

  const actions = (
    <TopActions>
      <button className={'btn btn--line' + (autoBusy ? ' is-busy' : '')} type="button" onClick={autoAssign}><Icon name="zap" size={16} /><span>{t('dispatch.auto')}</span></button>
    </TopActions>
  );
  if (!d) return actions;

  const cls = selected?.classId;
  const best = d.drivers.find(x => cls && x.car && x.car.use === cls) || d.drivers[0];
  const className = id => { const c = (pricing?.transfer || []).find(x => x.id === id); return c ? L(c.name) : id; };

  async function assign(dr) {
    if (!selected) { toast(t('dispatch.select'), 'error'); return; }
    const ref = selected.ref;
    setBusy(dr.id);
    try {
      await post('/api/assign', { ref, driverId: dr.id });
      setLeaving({ ref, driverId: dr.id });
      setTimeout(() => reloadWith(`${ref} → ${dr.name}`), 380);
    } catch (err) { toast(err.message, 'error'); setBusy(''); }
  }

  const nearestText = best ? t('dispatch.nearest', { km: best.distanceKm }) : t('dispatch.noDrivers');
  const pts = {
    jobs: d.waiting.filter(b => b.pickupGeo).map(b => ({ ref: b.ref, lat: b.pickupGeo.lat, lng: b.pickupGeo.lng, label: b.pickup })),
    drivers: d.drivers.filter(x => x.loc).map(x => ({ id: x.id, name: x.name, lat: x.loc.lat, lng: x.loc.lng }))
  };

  return (
    <>
      {actions}
      <section className="dispatch">
        <div>
          <p className="eyebrow">{t('dispatch.waiting', { n: d.waiting.length })}</p>
          <div className="jobs">
            {!d.waiting.length ? <p className="empty card"><Icon name="circle-check" size={18} />{t('dispatch.empty')}</p> : null}
            {d.waiting.map((b, i) => (
              <button key={b.ref} type="button" style={{ '--d': i }} data-job={b.ref}
                className={'job reveal' + (selected?.ref === b.ref ? ' is-selected' : '') + (leaving?.ref === b.ref ? ' is-leaving' : '')}
                onClick={() => setSelRef(b.ref)}>
                <span className="job__head"><span className="eyebrow">{serviceLabel(b)}{b.classId ? <> · {className(b.classId)}</> : null}</span><Pill kind="status" value={b.status} /></span>
                <ol className="route">
                  <li><span className="dot"></span><span>{b.pickup}</span></li>
                  <li><span className="dot dot--sq"></span><span>{b.dropoff || (b.hours ? t('drawer.hours', { n: b.hours }) : '—')}</span></li>
                </ol>
                <span className="meta"><span><Icon name="calendar" size={14} />{day(b.pickupAt)} <span className="mono">{time(b.pickupAt)}</span></span>{b.flight ? <span><Icon name="plane" size={14} /><span className="mono">{b.flight}</span></span> : null}<span className="mono">{b.ref}</span></span>
                <span className="job__total"><span>{t('overview.total')}</span><strong className="mono">OMR {omr(b.amount)}</strong></span>
              </button>
            ))}
          </div>
        </div>
        <div className="dispatch__right">
          <p className="eyebrow">{t('dispatch.near')}</p>
          {config?.googleMapsKey ? (
            <div className="map map--google card">
              <GoogleMap apiKey={config.googleMapsKey} lang={lang} center={config.mapCenter} jobs={pts.jobs} drivers={pts.drivers} selected={selected?.ref} />
              <span className="map__chip">{nearestText}</span>
            </div>
          ) : (
            <div className="map card">
              <DrawnMap />
              <span className="map__chip">{nearestText}</span>
              <span className="map__note">{t('dispatch.mapNote')}</span>
            </div>
          )}
          <div className="drivers-near">
            {!d.drivers.length ? <p className="empty card">{t('dispatch.noDrivers')}</p> : null}
            {d.drivers.map((dr, i) => (
              <div key={dr.id} className={'near card reveal' + (best && best.id === dr.id ? ' is-best' : '')} style={{ '--d': i, ...(leaving?.driverId === dr.id ? { opacity: 0 } : {}) }} data-driver={dr.id}>
                <span className="avatar">{initials(dr.name)}</span>
                <div className="near__txt">
                  <strong>{dr.name} <span className="rating"><Icon name="star" size={13} />{Number(dr.rating || 0).toFixed(1)}</span><span className="tag tag--match" hidden={!cls || !dr.car || dr.car.use !== cls}>{t('dispatch.match')}</span></strong>
                  <small>{dr.car ? dr.car.model.replace('Mercedes-Benz ', '') : ''} · {t('dispatch.away', { km: dr.distanceKm })}</small>
                  {dr.car ? <span className="plate mono">{dr.car.plate}</span> : null}
                </div>
                <button className={'btn btn--line btn--sm' + (busy === dr.id ? ' is-busy' : '')} type="button" data-assign-driver={dr.id} onClick={() => assign(dr)}>{t('dispatch.assign')}</button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
