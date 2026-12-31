/**
 * City-to-city routes.
 *   GET    /api/routes       → { r: { list, kpi } }
 *   POST   /api/routes       { id?, from, to, km, hours, live, business, first, van } → { route }
 *   PUT    /api/routes/:id   { from, to, km, hours, business, first, van, live? } → { route }   (live kept unless sent)
 *   PATCH  /api/routes/:id   { live } → { route }
 *   DELETE /api/routes/:id   {} → { deleted }
 */
const router = require('express').Router();
const cityRoutes = require('../controllers/cityRoutes.controller');

router.get('/routes', cityRoutes.list);
router.post('/routes', cityRoutes.save);
router.put('/routes/:id', cityRoutes.update);
router.patch('/routes/:id', cityRoutes.toggle);
router.delete('/routes/:id', cityRoutes.remove);

module.exports = router;
