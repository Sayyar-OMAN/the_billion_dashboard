/** Google Maps JS, loaded once (only when the backend gives a browser key), and the dashboard's map style. */
/* ---------- Google Maps JS (only when the backend gives a browser key) ---------- */
let gmapsPromise = null;
export function loadGoogleMaps(key, lang) {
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


export const MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#f3f1ec' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e9e2d4' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dfe6ea' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#666665' }] }
];
