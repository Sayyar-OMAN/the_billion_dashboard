# The Billion — Control dashboard

Operations dashboard: bookings, dispatch, fleet, drivers, customers, business accounts, promotions, payments, messages, pricing, routes.
لوحة تحكم The Billion: الحجوزات، التوزيع، الأسطول، السائقون، العملاء، الحسابات، العروض، المدفوعات، الرسائل، الأسعار والمسارات.

| Folder | What | Port |
|---|---|---|
| [`frontend/`](frontend) | React (Vite) — same design as before (English + Arabic RTL) | 5173 in development |
| [`backend/`](backend) | Node.js + MySQL API; serves the built React app; creates the database | 4001 |

## Run · التشغيل

```bash
cd backend && cp .env.example .env && npm install
npm run db:setup          # creates thebillion_staging (+ demo data). Refuses names without _staging.
cd ../frontend && npm install && npm run build
cd ../backend && npm start                      # http://localhost:4001
# development: npm run dev in frontend/ → http://localhost:5173 (proxies /api to 4001)
```

Sign in: `admin@thebillion.om` with the `ADMIN_PASSWORD` set in `backend/.env`.

The passenger and driver apps still call this address for `/api/rider`, `/api/public` and `/api/driver`; the backend passes them on to the passenger (5001) and driver (5002) backends, so the apps need no change.

The previous Express + EJS version is in git history.
