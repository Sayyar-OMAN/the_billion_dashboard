/**
 * The Express app (no listening — see server.js).
 *  - JSON API for the React dashboard (../frontend), staff sign-in with a session cookie  → routes/
 *  - Serves the built React app (../frontend/dist) with an SPA fallback
 *  - Passes the apps' old paths on to the new backends: /api/rider/* and /api/public/* → passenger backend,
 *    /api/driver/* → driver backend (the apps were built against this address and are not changed)
 */
const path = require('path');
const fs = require('fs');
const express = require('express');
const compression = require('compression');
const helmet = require('helmet');

const appCfg = require('./config/app');
const forward = require('./middleware/forward');
const { errorHandler } = require('./middleware/errorHandler');
const routes = require('./routes');

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const DIST = path.resolve(process.env.FRONTEND_DIST || path.join(__dirname, '..', 'frontend', 'dist'));
const origin = u => { try { return new URL(u).origin; } catch { return null; } };
const FILES_ORIGIN = origin(process.env.FILE_PUBLIC_URL || appCfg.fileServer.url);
const WEBSITE_ORIGIN = origin(process.env.WEBSITE_URL || ''); // stock photos of classes and rental cars live on the website

// TRUST_PROXY = how many proxies (nginx, load balancer) sit in front of this server.
// Unset/empty → none: X-Forwarded-For is ignored, so it cannot be used to dodge the rate limits.
const TRUST_PROXY = String(process.env.TRUST_PROXY || '').trim();
if (TRUST_PROXY && !/^\d+$/.test(TRUST_PROXY)) console.warn('[config] TRUST_PROXY must be a number of proxy hops — ignored');
app.set('trust proxy', /^\d+$/.test(TRUST_PROXY) ? Number(TRUST_PROXY) : false);
app.disable('x-powered-by');

// BASE_PATH (e.g. /thebillion-dashboard): the app answers under that prefix AND at the root, so the same
// process works behind https://sayyar.om/thebillion-dashboard and on its own domain. The prefix is
// removed here, before anything else sees the URL; res.locals.base keeps it for redirects.
const BASE = ('/' + String(process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '')).replace(/^\/$/, '');
app.use((req, res, next) => {
  res.locals.base = '';
  if (BASE && (req.url === BASE || req.url.startsWith(BASE + '/') || req.url.startsWith(BASE + '?'))) {
    const rest = req.url.slice(BASE.length);
    req.url = rest.startsWith('/') ? rest : '/' + rest;
    res.locals.base = BASE;
  }
  next();
});

// API answers and downloads carry customer data: never stored by a CDN (Cloudflare caches *.csv by default)
// or a shared cache. A forwarded answer may still replace this with the upstream service's own header.
app.use((req, res, next) => {
  if (/^\/(api|export)(\/|$)/.test(req.path)) res.set('Cache-Control', 'private, no-store');
  next();
});

/* ---------- the apps' old paths → new backends (before any body parsing, so bodies pass through untouched) ---------- */
app.use(['/api/rider', '/api/public'], forward(() => appCfg.passengerApi));
app.use('/api/driver', forward(() => appCfg.driverApi));

/* ---------- security + parsing ---------- */
const G = appCfg.googleMapsKey ? {
  script: ['https://maps.googleapis.com', 'https://maps.gstatic.com', "'unsafe-eval'"],
  style: ["'unsafe-inline'", 'https://fonts.googleapis.com'],
  img: ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com', 'blob:'],
  connect: ['https://*.googleapis.com', 'https://*.google.com', 'https://*.gstatic.com'],
  font: ['https://fonts.gstatic.com']
} : { script: [], style: [], img: [], connect: [], font: [] };
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'", ...G.script], styleSrc: ["'self'", "'unsafe-inline'", ...G.style], styleSrcAttr: ["'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', ...(FILES_ORIGIN ? [FILES_ORIGIN] : []), ...(WEBSITE_ORIGIN ? [WEBSITE_ORIGIN] : []), ...G.img], fontSrc: ["'self'", ...G.font], connectSrc: ["'self'", ...G.connect], workerSrc: ["'self'", 'blob:'],
      formAction: ["'self'"], frameAncestors: ["'none'"], upgradeInsecureRequests: isProd ? [] : null
    }
  },
  crossOriginResourcePolicy: { policy: 'same-site' }
}));
app.use(compression());
// car photos arrive as resized data URLs, so only /api/cars and a class / rental car's details accept larger bodies
const jsonSmall = express.json({ limit: '50kb' }), jsonPhoto = express.json({ limit: '8mb' });
const PHOTO_PATHS = /^\/api\/(cars(\/|$)|pricing\/(transfer|rental)\/[^/]+$)/;
app.use((req, res, next) => (PHOTO_PATHS.test(req.path) ? jsonPhoto : jsonSmall)(req, res, next));

/* ---------- API + downloads ---------- */
app.use(routes);

/* ---------- the React app ---------- */
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { maxAge: isProd ? '7d' : 0, index: false }));
  app.get('*', (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(DIST, 'index.html')); });
} else {
  app.get('*', (req, res) => res.status(503).type('text/plain').send('The dashboard frontend is not built yet: cd ../frontend && npm install && npm run build (or use npm run dev on port 5173).'));
}

app.use(errorHandler);

module.exports = app;
