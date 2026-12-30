# The Billion — Dashboard backend

Node.js · Express · MySQL (`mysql2`). JSON API for the React dashboard in [`../frontend`](../frontend), staff sign-in, and the database setup for the whole platform.
الواجهة الخلفية للوحة التحكم: واجهة JSON للوحة React، وتسجيل دخول الموظفين، وإنشاء قاعدة البيانات.

## Run · التشغيل

```bash
cp .env.example .env          # fill DB_PASSWORD, SESSION_SECRET, FILE_SERVER_TOKEN
npm install
npm run db:setup              # creates thebillion_staging + tables + demo data (only if empty)
npm start                     # http://localhost:4001
```

- `npm run db:reset` erases every row in `DB_NAME` and seeds the demo data again.
- Both commands **refuse any database whose name does not end with `_staging`**, and never touch other databases.
- Sign in: `admin@thebillion.om` and the password set in `.env` (from `ADMIN_EMAIL` / `ADMIN_PASSWORD` — quote values that contain `#` in `.env`).
- The backend serves the built React app from `../frontend/dist` (`cd ../frontend && npm run build`). During development run the frontend with `npm run dev` (port 5173, proxies `/api` here).

## The apps keep working unchanged · التطبيقات تعمل بدون أي تعديل

The passenger and driver apps were built against this address (port 4001). Their paths are passed on:

| Path | Goes to |
|---|---|
| `/api/rider/*`, `/api/public/*` | website + passenger backend (`PASSENGER_API_URL`, port 5001) |
| `/api/driver/*` | driver backend (`DRIVER_API_URL`, port 5002) |

## API (staff session cookie `tb_session`)

Read: `GET /api/overview · /bookings?tab=&q= · /bookings/:ref · /dispatch · /fleet · /drivers · /customers?q= · /pricing · /payments · /routes · /messages · /promos · /accounts · /search?q= · /live?since= · /badges · /config · /auth/me`
Change: `POST /api/auth/login · /auth/logout · /bookings · /assign · /auto-assign · /cars · /drivers · /drivers/:id/documents/:type · /customers/:id/verify · /customers/:id/password · /settings/password · /payouts · /routes · /promos · /accounts`, `PATCH /api/bookings/:ref · /cars/:id · /drivers/:id · /messages/:id · /routes/:id · /promos/:code · /accounts/:id`, `PUT /api/pricing`
Files: `GET /api/drivers/:id/documents/:type/file` (document photo from the private file bucket), `GET /export/payments.csv?lang=en|ar`

Sessions: the cookie holds the user id and `users.session_v`; **sign-out and password change bump it**, so every earlier cookie of that user stops working on the server. After updating the code run `npm run db:setup` once on an existing `_staging` database: it adds the `session_v` column if it is missing (nothing else changes).

Settings → “Website sync” shows `WEBSITE_URL` (from `.env`). The website and the dashboard share one database, so website / app bookings appear here at once; the website's optional `/api/admin/*` feed (`ADMIN_TOKEN`) is not needed by the dashboard.

New bookings made here get a random reference (`TB-` + 6 letters/digits, like the website) and their price includes 5% VAT, with the same `price` JSON as website bookings (a typed amount is the total incl. VAT).

## Tests

`npm test` (Jest + supertest) resets and seeds `thebillion_test_staging` and runs `tests/*.test.js`; the file server and the app backends are replaced by small mock servers. Cross-service flows: `../../tests_the_billion`.

## Project structure

A request goes **route → controller → service**: routes only list paths, controllers pick the input from the request and
shape the reply, services hold the business rules and the SQL.

```
server.js              loads .env, starts the app (npm start)
app.js                 Express app: trust proxy, app-path forwarding (before body parsing), helmet/CSP, compression,
                       JSON body limits, routes, ../frontend/dist + SPA fallback, error handler
routes/
  index.js             /api (staff session, public routes, guard, area routers, 404) and /export
  public.routes.js     login, logout, health (no session needed)
  <area>.routes.js     auth, meta (config), live (+badges), search, overview, bookings, dispatch, fleet (cars), drivers
                       (+documents), customers, pricing, payments (+payouts), cityRoutes (/api/routes), promos, accounts,
                       messages, export (payments CSV) — each file lists its endpoints at the top
controllers/           <area>.controller.js — request → service call → reply
services/              <area>.service.js — business rules + database; common.service.js (shared loaders),
                       input.js (input cleaning), files.service.js (file storage server client)
middleware/
  auth.js              staff session cookie tb_session: loadStaff, requireStaff (401), requireStaffPage (→ /login)
  jsonOnly.js          changes must send JSON (415)
  forward.js           the apps' old paths → passenger / driver backends
  handle.js            read() / act(): result → { ok: true, ... }; errors → the JSON error replies
  asyncHandler.js      async handler → errors to the error handler
  errorHandler.js      404 for unknown /api paths, bad JSON (400/413), anything else 500
lib/                   shared with the website and driver backends (keep identical):
                       db.js (mysql2 pool, UTC) · rows.js (rows → objects) · trips.js (status changes, assign, activity log)
                       · auth.js (passwords, signed tokens) · util.js (dates, money)
config/app.js          currency, VAT, driver share, other services' addresses
locales/               labels for the CSV export (en / ar)
db/schema.sql          all tables (shared by the dashboard, website/passenger and driver backends)
scripts/               db-setup.js (create database, --reset) · seed.js (demo data)
tests/                 Jest + supertest (see Tests)
```

## Behind a proxy (TRUST_PROXY)
`TRUST_PROXY` = how many proxies (nginx, load balancer) sit in front of the server. Set `TRUST_PROXY=1` behind one.
Unset or empty (the default) means the server is reached directly: `X-Forwarded-For` is ignored, so it cannot be used to get around the rate limits.
The website and driver servers also receive the apps' old paths through the dashboard's forwarder; count that as a hop.
