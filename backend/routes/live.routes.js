/**
 * Polling by the dashboard.
 *   GET /api/live?since=   → { now, fresh, awaiting }  (new website bookings since a time)
 *   GET /api/badges        → { dispatch, messages }    (menu badges)
 */
const router = require('express').Router();
const live = require('../controllers/live.controller');

router.get('/live', live.live);
router.get('/badges', live.badges);

module.exports = router;
