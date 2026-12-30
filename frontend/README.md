# The Billion — Control Dashboard · front end (React)

The operations dashboard as a React single-page app. Same pages, same look (it uses the original `app.css` / `v2.css` unchanged), English and Arabic (full RTL).
واجهة لوحة التحكم بتقنية React: نفس الصفحات ونفس التصميم (ملفات CSS الأصلية بدون تعديل)، بالعربية والإنجليزية مع دعم كامل للاتجاه من اليمين لليسار.

**Stack:** Vite · React 18 · react-router-dom 6 · plain JavaScript (JSX) · the original CSS. No UI framework.
The data and the sign-in come from the Node.js backend in `../backend` (port **4001**).
البيانات وتسجيل الدخول من الخادم (Node.js) في المجلد `../backend` على المنفذ 4001.

## Development · التطوير

```bash
npm install
npm run dev        # http://localhost:5173 — /api and /export go to http://127.0.0.1:4001
```

Start the backend first. To use a backend on another address: `API_TARGET=http://127.0.0.1:4011 npm run dev`.
شغّل الخادم أولاً، ثم افتح http://localhost:5173 .

## Production · النشر

```bash
npm run build      # → dist/
```

The backend serves `dist/` and answers every page URL (`/bookings`, `/fleet`, …) with `dist/index.html`.
`npm run preview` serves the built files on http://localhost:4173 with the same proxy, for a quick check.
الأمر `npm run build` ينتج المجلد `dist/` والخادم يعرضه، وكل روابط الصفحات تُرجع `index.html`.

## Notes · ملاحظات

- Language is kept in the browser (`localStorage.tb_lang`); the menu link switches it. اللغة محفوظة في المتصفح.
- Dates and times always show in the business time zone (Asia/Muscat, from `GET /api/config`).
- The Dispatch map uses Google Maps when the backend returns `googleMapsKey` in `/api/config` (the backend's content security policy must then allow `maps.googleapis.com` / `maps.gstatic.com`); otherwise the drawn map is shown.
- Car photos are resized in the browser (longest side 1600 px, JPEG) and sent as data URLs to `/api/cars`.
- New website bookings are checked every 15 s (`/api/live`) and show as a toast; the Dispatch badge updates too.

## Files · الملفات

```
src/main.jsx, App.jsx      routes and the session check
src/api.js                 fetch wrapper (cookie session, JSON, 401 → /login)
src/i18n.jsx, locales/     Arabic / English texts (same keys as the EJS version)
src/state.jsx              user, config, price list, badges, toasts, drawer, page reloads
src/lib/format.js          number / date helpers (Asia/Muscat)
src/components/            Layout, Sidebar, TopBar, BookingDrawer, Palette (⌘K), Dialogs, Toasts, Kpi, Pill, Icon…
src/pages/                 one file per page
public/                    css, fonts, brand, img (copied from the EJS version)
```
