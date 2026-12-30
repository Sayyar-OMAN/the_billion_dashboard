/**
 * Works without a staff session.
 *   POST /api/auth/login    { email, password } → session cookie (8 wrong tries per IP in 15 min → 429)
 *   POST /api/auth/logout   ends every session of the user
 *   GET  /api/health        database reachable
 */
const router = require('express').Router();
const auth = require('../controllers/auth.controller');
const meta = require('../controllers/meta.controller');

router.post('/auth/login', auth.login);
router.post('/auth/logout', auth.logout);
router.get('/health', meta.health);

module.exports = router;
