/**
 * Signed-in staff member.
 *   GET  /api/auth/me              → { user }
 *   POST /api/settings/password    { current, next, confirm } → other sessions end, fresh cookie
 */
const router = require('express').Router();
const auth = require('../controllers/auth.controller');

router.get('/auth/me', auth.me);
router.post('/settings/password', auth.changePassword);

module.exports = router;
