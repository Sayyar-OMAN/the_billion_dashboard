/**
 *   GET   /api/bookings?tab=&q=   → { tab, list, counts }
 *   GET   /api/bookings/:ref      → { b, drivers, car } (404 when unknown)
 *   POST  /api/bookings           new booking made by staff → { booking }
 *   PATCH /api/bookings/:ref      { status } → { booking }
 */
const router = require('express').Router();
const bookings = require('../controllers/bookings.controller');

router.get('/bookings', bookings.list);
router.get('/bookings/:ref', bookings.detail);
router.post('/bookings', bookings.create);
router.patch('/bookings/:ref', bookings.setStatus);

module.exports = router;
