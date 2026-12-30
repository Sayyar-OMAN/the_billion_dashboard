/**
 *   GET /api/overview   → { o: { kpi, days, fleet, attention, live } }
 */
const router = require('express').Router();
const overview = require('../controllers/overview.controller');

router.get('/overview', overview.overview);

module.exports = router;
