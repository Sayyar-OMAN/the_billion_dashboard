/**
 *   GET /api/search?q=   → { results: [{ type, id, title, sub }] }  (bookings, customers, drivers, cars)
 */
const router = require('express').Router();
const search = require('../controllers/search.controller');

router.get('/search', search.search);

module.exports = router;
