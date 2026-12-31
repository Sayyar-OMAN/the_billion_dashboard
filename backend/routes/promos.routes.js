/**
 *   GET    /api/promos         → { p: { list, kpi } }
 *   POST   /api/promos         { code, kind, value, appliesTo, maxUses, expires, live, note } → { promo }
 *   PUT    /api/promos/:code   { code?, kind, value, appliesTo, maxUses, expires, note, live? } → { promo }
 *                              (code = new name: only while the code has never been used; live kept unless sent)
 *   PATCH  /api/promos/:code   { live } → { promo }
 *   DELETE /api/promos/:code   {} → { deleted }   (409 once the code has been used: pause it instead)
 */
const router = require('express').Router();
const promos = require('../controllers/promos.controller');

router.get('/promos', promos.list);
router.post('/promos', promos.save);
router.put('/promos/:code', promos.update);
router.patch('/promos/:code', promos.toggle);
router.delete('/promos/:code', promos.remove);

module.exports = router;
