/**
 * The Billion — control dashboard backend (Node.js + Express + MySQL). The app itself is in app.js.
 * Run:  npm install && npm run db:setup && npm start   →  http://localhost:4001
 */
const path = require('path');
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* no .env — use the environment */ }
const app = require('./app');

const PORT = process.env.PORT || 4001;

// started directly (npm start) → listen; required by tests → just the app
if (require.main === module) app.listen(PORT, () => console.log(`The Billion dashboard backend on http://localhost:${PORT}  (database ${process.env.DB_NAME})`));

module.exports = app;
