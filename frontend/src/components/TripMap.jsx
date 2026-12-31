/**
 * The route of one booking, for the booking drawer: A (pickup) → B (drop-off) along the roads (Google Directions;
 * a dashed straight line when no route can be had), the car at its last GPS point while the trip is under way,
 * route length + drive time, and a link that opens the same route in Google Maps.
 */
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';
import { loadGoogleMaps, MAP_STYLES } from '../lib/gmaps.js';

export default function TripMap({ apiKey, pickup, dropoff, car }) {
  const { t, lang } = useI18n();
  const el = useRef(null);
  const M = useRef(null); // { g, map, svc, marks: [], renderer, line }
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [route, setRoute] = useState(null);

  useEffect(() => {
    let gone = false;
    loadGoogleMaps(apiKey, lang).then(g => {
      if (gone || !el.current) return;
      const map = new g.Map(el.current, { center: pickup || dropoff, zoom: 12, disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'cooperative', styles: MAP_STYLES });
      M.current = { g, map, svc: new g.DirectionsService(), marks: [], renderer: null, line: null };
      setReady(true);
    }, () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [apiKey, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // the route: only when the two points change
  const routeKey = JSON.stringify([pickup, dropoff]);
  useEffect(() => {
    const m = M.current; if (!ready || !m) return;
    const { g, map } = m;
    let stale = false;
    if (m.renderer) { m.renderer.setMap(null); m.renderer = null; }
    if (m.line) { m.line.setMap(null); m.line = null; }
    setRoute(null);
    const bounds = new g.LatLngBounds();
    [pickup, dropoff, car].forEach(p => p && bounds.extend(p));
    if (!bounds.isEmpty()) { map.fitBounds(bounds, 40); g.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() > 15) map.setZoom(15); }); }
    if (pickup && dropoff) {
      m.svc.route({ origin: pickup, destination: dropoff, travelMode: g.TravelMode.DRIVING, region: 'om' }, (res, status) => {
        if (stale) return;
        if (status !== 'OK' || !res) {
          m.line = new g.Polyline({ map, path: [pickup, dropoff], strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#0F1319', scale: 3 }, offset: '0', repeat: '14px' }] });
          setRoute({ none: true });
          return;
        }
        m.renderer = new g.DirectionsRenderer({ map, directions: res, suppressMarkers: true, preserveViewport: true, polylineOptions: { strokeColor: '#0F1319', strokeOpacity: 0.85, strokeWeight: 5 } });
        const leg = res.routes[0]?.legs?.[0];
        if (leg) setRoute({ km: leg.distance.value / 1000, min: Math.round(leg.duration.value / 60) });
        if (res.routes[0]?.bounds) map.fitBounds(car ? res.routes[0].bounds.extend(car) : res.routes[0].bounds, 40);
      });
    }
    return () => { stale = true; };
  }, [ready, routeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // markers: A, B and the car (the car moves with every refresh of the drawer)
  useEffect(() => {
    const m = M.current; if (!ready || !m) return;
    const { g, map } = m;
    m.marks.forEach(x => x.setMap(null)); m.marks = [];
    const dot = (fill, scale) => ({ path: g.SymbolPath.CIRCLE, scale, fillColor: fill, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 });
    if (pickup) m.marks.push(new g.Marker({ map, position: pickup, zIndex: 5, label: { text: 'A', color: '#fff', fontWeight: '600' }, icon: dot('#B39670', 11) }));
    if (dropoff) m.marks.push(new g.Marker({ map, position: dropoff, zIndex: 5, label: { text: 'B', color: '#fff', fontWeight: '600' }, icon: dot('#0F1319', 11) }));
    if (car) m.marks.push(new g.Marker({ map, position: car, zIndex: 9, title: t('v2.drawer.liveLocation'),
      icon: { path: g.SymbolPath.FORWARD_CLOSED_ARROW, scale: 6, fillColor: '#1E7F4F', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } }));
  }, [ready, JSON.stringify([pickup, dropoff, car])]); // eslint-disable-line react-hooks/exhaustive-deps

  const pt = p => `${p.lat},${p.lng}`;
  const gmaps = pickup && dropoff ? `https://www.google.com/maps/dir/?api=1&origin=${pt(pickup)}&destination=${pt(dropoff)}&travelmode=driving`
    : `https://www.google.com/maps?q=${pt(pickup || dropoff)}`;
  const chip = !dropoff || !pickup ? t(pickup ? 'v2.near.pickupOnly' : 'v2.trip.dropoffOnly')
    : !route ? t('v2.near.routing') : route.none ? t('v2.trip.noRoute') : t('v2.near.route', { km: route.km < 10 ? route.km.toFixed(1) : Math.round(route.km), min: route.min });
  return (
    <div className="tripmap">
      <div className="tripmap__map" ref={el}>{failed ? t('v2.trip.mapFailed') : null}</div>
      <div className="tripmap__bar">
        <span>{chip}{car ? <> · <span className="dstat dstat--available">{t('v2.trip.carOnMap')}</span></> : null}</span>
        <a className="link small" href={gmaps} target="_blank" rel="noopener noreferrer"><Icon name="navigation" size={14} />{t('v2.trip.openGoogle')}</a>
      </div>
    </div>
  );
}
