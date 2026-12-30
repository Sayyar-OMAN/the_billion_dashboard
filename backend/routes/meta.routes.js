/**
 *   GET /api/config   → websiteUrl, name, currency, vatRate, driverShare, timezone, googleMapsKey, mapCenter
 */
const router = require('express').Router();
const meta = require('../controllers/meta.controller');

router.get('/config', meta.config);

module.exports = router;
