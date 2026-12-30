/**
 *   GET   /api/drivers                              → { d: { list, kpi }, cars }
 *   POST  /api/drivers                              { name, phone, pin?, carId?, licenceExpiry?, permitExpiry? } → { driver }
 *   PATCH /api/drivers/:id                          → { driver }
 *   POST  /api/drivers/:id/documents/:type          { status: 'valid' | 'rejected' }
 *   GET   /api/drivers/:id/documents/:type/file     document photo (private file bucket)
 */
const router = require('express').Router();
const drivers = require('../controllers/drivers.controller');

router.get('/drivers', drivers.list);
router.post('/drivers', drivers.add);
router.patch('/drivers/:id', drivers.edit);
router.post('/drivers/:id/documents/:type', drivers.reviewDocument);
router.get('/drivers/:id/documents/:type/file', drivers.documentFile);

module.exports = router;
