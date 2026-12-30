/**
 *   GET  /api/customers?q=                 → { c: { list, kpi } }
 *   POST /api/customers/:id/verify         staff confirmed who owns the mobile (passenger app)
 *   POST /api/customers/:id/password       { password } temporary app password
 */
const router = require('express').Router();
const customers = require('../controllers/customers.controller');

router.get('/customers', customers.list);
router.post('/customers/:id/verify', customers.verify);
router.post('/customers/:id/password', customers.setPassword);

module.exports = router;
