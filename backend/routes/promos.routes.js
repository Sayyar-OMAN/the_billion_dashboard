/**
 *   GET   /api/promos         → { p: { list, kpi } }
 *   POST  /api/promos         { code, kind, value, appliesTo, maxUses, expires, live, note } → { promo }
 *   PATCH /api/promos/:code   { live } → { promo }
 */
const router = require('express').Router();
const promos = require('../controllers/promos.controller');

router.get('/promos', promos.list);
router.post('/promos', promos.save);
router.patch('/promos/:code', promos.toggle);

module.exports = router;
