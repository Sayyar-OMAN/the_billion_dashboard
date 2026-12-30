/**
 * Test environment: the dashboard under test uses the TEST database (real env vars override .env).
 * The file server and the passenger / driver backends are replaced by small mock servers in the test files that need them
 * (tests/mocks.js); the real services together are tested in ../../tests_the_billion.
 */
process.env.DB_NAME = process.env.TEST_DB_NAME || 'thebillion_test_staging';
// tests run as if behind one proxy, so each call can pick its client IP with X-Forwarded-For;
// tests/trust-proxy.test.js covers the default (no proxy → X-Forwarded-For ignored)
if (process.env.TRUST_PROXY === undefined) process.env.TRUST_PROXY = '1';
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-dashboard-secret-0123456789abcdef';
process.env.ADMIN_EMAIL = 'admin@thebillion.om';
process.env.ADMIN_PASSWORD = 'TheBillion#2026';
process.env.FILE_SERVER_TOKEN = 'test-file-token-0123456789abcdef';
process.env.FILE_SERVER_URL = 'http://127.0.0.1:9';
process.env.PASSENGER_API_URL = 'http://127.0.0.1:9';
process.env.DRIVER_API_URL = 'http://127.0.0.1:9';
process.env.GOOGLE_MAPS_BROWSER_KEY = '';
process.env.FRONTEND_DIST = require('path').join(__dirname, 'no-frontend-build');
process.env.DB_POOL = '4';
if (!/_test_staging$/.test(process.env.DB_NAME)) {
  throw new Error(`Refusing to run: DB_NAME must end with "_test_staging" (got "${process.env.DB_NAME}")`);
}
try {
  const vars = require('util').parseEnv(require('fs').readFileSync(require('path').join(__dirname, '..', '.env'), 'utf8'));
  for (const [k, v] of Object.entries(vars)) if (process.env[k] === undefined) process.env[k] = v;
} catch { /* no .env — use the environment */ }
