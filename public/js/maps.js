/* The Billion Control — Google Maps on the Dispatch page (only when GOOGLE_MAPS_BROWSER_KEY is set) */
(() => {
  'use strict';
  const el = document.querySelector('[data-gmap]');
  if (!el) return;
  let data = {};
  try { data = JSON.parse(document.querySelector('[data-gmap-points]').textContent); } catch {}
  const markers = new Map();

  window.__tbInitMap = () => {
    const g = window.google.maps;
    const center = data.center || { lat: 23.588, lng: 58.3829 };
    const map = new g.Map(el, {
      center, zoom: 11, disableDefaultUI: true, zoomControl: true, clickableIcons: false,
      styles: [
        { elementType: 'geometry', stylers: [{ color: '#f3f1ec' }] },
        { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
        { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dfe6ea' }] },
        { featureType: 'poi', stylers: [{ visibility: 'off' }] },
        { elementType: 'labels.text.fill', stylers: [{ color: '#666665' }] }
      ]
    });
    const bounds = new g.LatLngBounds();
    const pin = (fill, label) => ({ path: g.SymbolPath.CIRCLE, scale: label ? 9 : 7, fillColor: fill, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 });
    (data.jobs || []).forEach(j => {
      const m = new g.Marker({ map, position: { lat: j.lat, lng: j.lng }, title: `${j.ref} · ${j.label}`, icon: pin('#B39670', true) });
      markers.set(j.ref, m); bounds.extend(m.getPosition());
    });
    (data.drivers || []).forEach(d => {
      const m = new g.Marker({ map, position: { lat: d.lat, lng: d.lng }, title: d.name, icon: pin('#0F1319') });
      bounds.extend(m.getPosition());
    });
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, 48);
      g.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() > 14) map.setZoom(14); });
    }
    // selecting a job in the list moves the map to its pickup
    document.querySelectorAll('[data-job]').forEach(b => b.addEventListener('click', () => {
      const m = markers.get(b.dataset.job);
      if (m) { map.panTo(m.getPosition()); map.setZoom(14); m.setAnimation(g.Animation.BOUNCE); setTimeout(() => m.setAnimation(null), 1400); }
    }));
  };

  const s = document.createElement('script');
  s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(el.dataset.key)}&callback=__tbInitMap&loading=async&language=${el.dataset.lang === 'ar' ? 'ar' : 'en'}&region=OM`;
  s.async = true;
  s.onerror = () => { el.textContent = 'Google Maps could not be loaded. Check the API key.'; };
  document.head.appendChild(s);
})();
