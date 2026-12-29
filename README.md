> **v2** — matches the Blacklane-style website v2: new pages for **City-to-city routes**, **Promotions** (promo codes) and **Business accounts**, public APIs `/api/public/routes` and `/api/public/promo/:code`, and the v2 look (serif titles, pill buttons, cream surfaces). Runs on port **4001** beside the original (4000).
>
> **النسخة الثانية** — صفحات جديدة للرحلات بين المدن، ورموز العروض، وحسابات الشركات، بنفس الهوية. تعمل على المنفذ 4001.

# The Billion — Control Dashboard

Operations dashboard for The Billion: bookings, dispatch, fleet, drivers, customers, services & pricing, and payments.
لوحة تحكم The Billion: الحجوزات، توزيع الطلبات على السائقين، الأسطول، السائقون، العملاء، الخدمات والأسعار، والمدفوعات.

**Stack:** Node.js 18+ · Express · EJS (HTML templates) · plain CSS · vanilla JavaScript — no build step, no database server needed.
English and Arabic (full RTL).

---

## Quick start · التشغيل

```bash
npm install
npm start
```

Open http://localhost:4001 and sign in:

- Email: `admin@thebillion.om`
- Password: `TheBillion#2026`

Change these before going live (see **Settings** below). The first start creates `data/db.json` with demo data from the design.
`npm run seed` resets the demo data (this **erases** everything in `data/db.json`).

---

## Pages · الصفحات

| Page | What it does |
|---|---|
| **Overview** | Today's KPIs, revenue for the last 7 days (chart + table view), fleet status, "needs attention" list, today's bookings |
| **Bookings** | Tabs (all / upcoming / in progress / completed / cancelled), search, click any row for details, assign a driver, change status, cancel |
| **Dispatch** | Bookings waiting for a driver, nearest available drivers (class match highlighted), one-click assign, auto-assign |
| **Fleet** | Cars by status, mileage and next service, change status, add a car, maintenance plan |
| **Drivers** | Status, car, rating, trips, document warnings, add a driver |
| **Customers** | Totals, repeat rate, corporate accounts, search |
| **Services & pricing** | Edit transfer, rental and airport prices inline, pause/resume a service, save bar for unsaved changes |
| **Payments** | Collected, pending, deposits, amount due to drivers, record a driver payout, export CSV |

Extras: ⌘K / Ctrl+K command palette (search anything), collapsible sidebar, live badge and toast when a website booking arrives, Arabic/English switch.

## Project structure · هيكل المشروع

```
.
├── server.js              # Express server: sign-in, pages, JSON API
├── config/app.js          # Currency, VAT, driver share, website sync settings
├── lib/
│   ├── store.js           # JSON database (data/db.json) — swap for PostgreSQL later
│   ├── data.js            # Business rules: KPIs, dispatch, assign, status changes, new bookings
│   ├── auth.js            # Password hashing (scrypt) and signed session cookies
│   ├── sync.js            # Pulls new bookings from the website
│   └── icons.js           # Lucide icons
├── locales/en.js, ar.js   # All text
├── views/
│   ├── partials/          # Layout (sidebar, top bar), booking drawer, KPI tile, dialogs
│   └── pages/             # overview, bookings, dispatch, fleet, drivers, customers, pricing, payments, login
├── public/
│   ├── css/app.css        # Design (tokens at the top)
│   ├── js/app.js          # Drawer, ⌘K palette, dispatch, pricing editor, toasts, live updates
│   ├── fonts/  brand/
├── scripts/seed.js        # Demo data
└── data/                  # db.json lives here (ignored by git — it holds customer data)
```

## Settings · الإعدادات

Copy `.env.example` to `.env` (or set these on your host):

| Variable | |
|---|---|
| `PORT` | Default 4000 |
| `SESSION_SECRET` | Long random text. Without it, everyone is signed out when the server restarts |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account (used when `data/db.json` is created) |
| `WEBSITE_URL`, `WEBSITE_ADMIN_TOKEN` | Turn on website sync (below) |

## Connect the website · ربط الموقع

1. On the **website**, set `ADMIN_TOKEN=some-long-secret`.
2. On the **dashboard**, set `WEBSITE_URL=https://your-website` and `WEBSITE_ADMIN_TOKEN=some-long-secret` (the same value).
3. Every 30 seconds the dashboard pulls new website bookings. They appear with a **web** tag, in Dispatch, and as a toast.

The dashboard also serves the live price list at `GET /api/public/pricing` for the website and apps.

## API (signed-in, JSON)

| Method | Path | |
|---|---|---|
| POST | `/api/bookings` | New booking |
| PATCH | `/api/bookings/:ref` | `{ status }` — `on_way`, `completed`, `cancelled`, … |
| POST | `/api/assign` | `{ ref, driverId }` |
| POST | `/api/auto-assign` | Nearest available driver for every waiting booking |
| POST / PATCH | `/api/cars`, `/api/cars/:id` | Add a car / change status |
| POST | `/api/drivers` | Add a driver |
| PUT | `/api/pricing` | Save prices |
| POST | `/api/payouts` | Record a driver payout |
| GET | `/api/search?q=` | Search for the ⌘K palette |
| GET | `/export/payments.csv` | Payments export |

## Before launch · قبل الإطلاق

- [ ] Set `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and run behind HTTPS.
- [ ] Start with empty data: delete `data/db.json`, then remove the demo rows (or ask for an empty seed).
- [ ] Confirm the driver share (`config/app.js`, currently 60%).
- [ ] Replace the map placeholder in Dispatch with Google Maps or Mapbox, and real driver locations from the driver app.
- [ ] Move `lib/store.js` to PostgreSQL when the team or the data grows.
- [ ] Connect the payment gateway so payment status updates automatically.

---

© The Billion. All rights reserved.

## Driver app API (v2)

The Flutter driver app (`thebillion-app-v2`, `lib/main_driver.dart`) signs in with the driver's **mobile number + PIN** and uses `/api/driver/*`
(jobs offered, accept / decline, trip steps on the way → arrived → passenger on board → completed, live location, earnings, schedule).
The rider app follows a booking on `/api/public/track/:ref`. Full list at the top of `lib/driverApi.js`.

**PIN:** until a driver has a `pin` set (hashed with `lib/auth.js` → `hashPassword`), the PIN is the **last 4 digits of their mobile**. Set real PINs before launch.
Bookings reach drivers once they are in the dashboard: from the website sync (`WEBSITE_URL` + `WEBSITE_ADMIN_TOKEN`) or created here.

تطبيق السائق يسجّل الدخول برقم الجوال ورمز PIN (مؤقتاً: آخر 4 أرقام من الجوال)، ويستقبل الطلبات ويحدّث خطوات الرحلة وموقعه، ويرى أرباحه وجدوله.

## Passenger app API (`lib/riderApi.js`)

`/api/rider/register`, `/login`, `/forgot`, `/support`, and with a rider token: `/me` (GET, PATCH, DELETE), `/password`, `/bookings`,
`/bookings/:ref/cancel`, `/bookings/:ref/rate`. Accounts are customers with a password. The `.env` file is loaded at start
(`SESSION_SECRET` keeps staff and app users signed in across restarts).
