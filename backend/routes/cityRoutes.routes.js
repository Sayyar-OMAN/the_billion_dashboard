/**
 * City-to-city routes.
 *   GET   /api/routes       → { r: { list, kpi } }
 *   POST  /api/routes       { id?, from, to, km, hours, live, business, first, van } → { route }
 *   PATCH /api/routes/:id   { live } → { route }
 */
const router = require('express').Router();
const cityRoutes = require('../controllers/cityRoutes.controller');

router.get('/routes', cityRoutes.list);
router.post('/routes', cityRoutes.save);
router.patch('/routes/:id', cityRoutes.toggle);

module.exports = router;
