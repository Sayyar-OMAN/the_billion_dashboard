/**
 *   GET  /api/dispatch      → { d: { waiting, drivers } }
 *   POST /api/assign        { ref, driverId } → { booking }
 *   POST /api/auto-assign   → { assigned: [{ ref, driver }] }
 */
const router = require('express').Router();
const dispatch = require('../controllers/dispatch.controller');

router.get('/dispatch', dispatch.dispatch);
router.post('/assign', dispatch.assign);
router.post('/auto-assign', dispatch.autoAssign);

module.exports = router;
