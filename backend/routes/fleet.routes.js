/**
 *   GET   /api/fleet      → { f: { cars, kpi } }
 *   POST  /api/cars       { model, plate, use, km, year, color, seats, photo? } → { car }   (bodies up to 8 MB: photo data URL)
 *   PATCH /api/cars/:id   any of the above, status, serviceDueKm, removePhoto → { car }
 */
const router = require('express').Router();
const fleet = require('../controllers/fleet.controller');

router.get('/fleet', fleet.fleet);
router.post('/cars', fleet.addCar);
router.patch('/cars/:id', fleet.editCar);

module.exports = router;
