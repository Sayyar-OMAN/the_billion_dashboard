/** pages/dispatch.ejs + dispatch code (app.js) + Google map (maps.js) */
import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Pill from '../components/Pill.jsx';
import { TopActions } from '../components/Layout.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { post } from '../api.js';
import { rankDrivers, whereText, statusKey, classMatch } from '../lib/drivers.js';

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

/**
 * One map for the page: every waiting pickup as a small dot; the selected booking as A (pickup) → B (drop-off)
 * with its road route (Google Directions; a straight dashed line when no route can be had); drivers at their
 * last GPS point (green online, gold on a trip, grey offline). The map is made once; markers and route follow the data.
 */
function GoogleMap({ apiKey, lang, center, jobs, drivers, selected, onRoute }) {
  const el = useRef(null);
  const G = useRef(null); // { g, map, dots: [], drv: [], sel: [], line, renderer, svc }
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    loadGoogleMaps(apiKey, lang).then(g => {
      if (gone || !el.current) return;
      const map = new g.Map(el.current, {
        center: center || { lat: 23.588, lng: 58.3829 }, zoom: 11, disableDefaultUI: true, zoomControl: true, clickableIcons: false,
        styles: [
          { elementType: 'geometry', stylers: [{ color: '#f3f1ec' }] },
          { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
          { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e9e2d4' }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dfe6ea' }] },
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
          { elementType: 'labels.text.fill', stylers: [{ color: '#666665' }] }
        ]
      });
      G.current = { g, map, dots: [], drv: [], sel: [], line: null, svc: new g.DirectionsService(), renderer: null };
      setReady(true);
    }, () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [apiKey, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const key = JSON.stringify([jobs, drivers, selected && [selected.ref, selected.pickupGeo, selected.dropoffGeo]]);
  useEffect(() => {
    const M = G.current; if (!ready || !M) return;
    const { g, map } = M;
    let stale = false;
    [...M.dots, ...M.drv, ...M.sel].forEach(m => m.setMap(null)); M.dots = []; M.drv = []; M.sel = [];
    if (M.line) { M.line.setMap(null); M.line = null; }
    if (M.renderer) { M.renderer.setMap(null); M.renderer = null; }
    const dot = (fill, scale) => ({ path: g.SymbolPath.CIRCLE, scale, fillColor: fill, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 });
    const bounds = new g.LatLngBounds();
    const A = selected?.pickupGeo, B = selected?.dropoffGeo;
    jobs.filter(j => j.ref !== selected?.ref).forEach(j => M.dots.push(new g.Marker({ map, position: { lat: j.lat, lng: j.lng }, title: `${j.ref} · ${j.label}`, icon: dot('#B39670', 5), opacity: 0.7 })));
    const colour = { available: '#1E7F4F', on_trip: '#B39670', off: '#9AA0A6' };
    drivers.forEach(d => M.drv.push(new g.Marker({ map, position: { lat: d.lat, lng: d.lng }, title: d.name, zIndex: 5,
      icon: { path: 'M -7 0 a 7 7 0 1 0 14 0 a 7 7 0 1 0 -14 0', fillColor: colour[d.status] || '#0F1319', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2, scale: 1 },
      label: { text: d.initials, color: '#fff', fontSize: '8px', fontWeight: '600' } })));
    if (A) { M.sel.push(new g.Marker({ map, position: A, zIndex: 9, label: { text: 'A', color: '#fff', fontWeight: '600' }, icon: dot('#B39670', 11), title: selected.pickup })); bounds.extend(A); }
    if (B) { M.sel.push(new g.Marker({ map, position: B, zIndex: 9, label: { text: 'B', color: '#fff', fontWeight: '600' }, icon: dot('#0F1319', 11), title: selected.dropoff })); bounds.extend(B); }
    // nearby drivers make the view too: those within 40 km of the pickup
    drivers.forEach(d => { if (!A || Math.abs(d.lat - A.lat) + Math.abs(d.lng - A.lng) < 0.4) bounds.extend({ lat: d.lat, lng: d.lng }); });
    if (!A) jobs.forEach(j => bounds.extend({ lat: j.lat, lng: j.lng }));
    const fit = () => { if (!bounds.isEmpty()) { map.fitBounds(bounds, 56); g.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() > 15) map.setZoom(15); }); } };
    fit();
    onRoute(null);
    if (A && B) {
      const straight = () => {
        M.line = new g.Polyline({ map, path: [A, B], strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#0F1319', scale: 3 }, offset: '0', repeat: '14px' }] });
      };
      M.svc.route({ origin: A, destination: B, travelMode: g.TravelMode.DRIVING, region: 'om' }, (res, status) => {
        if (stale) return;
        if (status !== 'OK' || !res) { straight(); return; }
        M.renderer = new g.DirectionsRenderer({ map, directions: res, suppressMarkers: true, preserveViewport: true,
          polylineOptions: { strokeColor: '#0F1319', strokeOpacity: 0.85, strokeWeight: 5 } });
        const leg = res.routes[0]?.legs?.[0];
        if (leg) { onRoute({ km: leg.distance.value / 1000, min: Math.round(leg.duration.value / 60) }); res.routes[0].bounds && map.fitBounds(res.routes[0].bounds.union(bounds), 56); }
      });
    }
    return () => { stale = true; };
  }, [ready, key]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const [route, setRoute] = useState(null); // { km, min } of the selected booking (Google Directions)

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

  // drivers for the selected booking: its class first, online first, nearest last known position, rating
  const list = rankDrivers(d.drivers, selected);
  const best = list[0];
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

  const chip = !selected ? t('dispatch.select')
    : route ? t('v2.near.route', { km: route.km < 10 ? route.km.toFixed(1) : Math.round(route.km), min: route.min })
    : !selected.pickupGeo ? t('v2.near.noPoint')
    : !selected.dropoffGeo ? t('v2.near.pickupOnly') : t('v2.near.routing');
  const pts = {
    jobs: d.waiting.filter(b => b.pickupGeo).map(b => ({ ref: b.ref, lat: b.pickupGeo.lat, lng: b.pickupGeo.lng, label: b.pickup })),
    drivers: d.drivers.filter(x => x.loc).map(x => ({ id: x.id, name: x.name, initials: initials(x.name), status: x.status, lat: x.loc.lat, lng: x.loc.lng }))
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
                onClick={() => {
                  setSelRef(b.ref);
                  // one column (phone / narrow window): the map sits under the list, so bring it into view
                  if (window.matchMedia('(max-width: 960px)').matches) document.querySelector('.dispatch__right')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}>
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
          <p className="eyebrow">{t('v2.near.title')}</p>
          {config?.googleMapsKey ? (
            <div className="map map--google card">
              <GoogleMap apiKey={config.googleMapsKey} lang={lang} center={config.mapCenter} jobs={pts.jobs} drivers={pts.drivers} selected={selected} onRoute={setRoute} />
              <span className="map__chip">{chip}</span>
            </div>
          ) : (
            <div className="map card">
              <DrawnMap />
              <span className="map__chip">{chip}</span>
              <span className="map__note">{t('dispatch.mapNote')}</span>
            </div>
          )}
          <div className="drivers-near">
            {!list.length ? <p className="empty card">{t('dispatch.noDrivers')}</p> : null}
            {list.map((dr, i) => (
              <div key={dr.id} className={'near card reveal' + (best && best.id === dr.id ? ' is-best' : '')} style={{ '--d': i, ...(leaving?.driverId === dr.id ? { opacity: 0 } : {}) }} data-driver={dr.id}>
                <span className="avatar">{initials(dr.name)}</span>
                <div className="near__txt">
                  <strong>{dr.name} <span className="rating"><Icon name="star" size={13} />{Number(dr.rating || 0).toFixed(1)}</span><span className="tag tag--match" hidden={!classMatch(dr, selected)}>{t('dispatch.match')}</span></strong>
                  <small><span className={'dstat dstat--' + dr.status}>{t('v2.near.' + statusKey(dr.status))}</span>{dr.car ? ' · ' + dr.car.model.replace('Mercedes-Benz ', '') : ''} · {whereText(t, dr, selected)}</small>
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
