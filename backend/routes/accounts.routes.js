/**
 * Business accounts.
 *   GET   /api/accounts       → { a: { list, kpi } }
 *   POST  /api/accounts       { name, contact, email, billing, creditLimit, discount, booker } → { account }
 *   PATCH /api/accounts/:id   { live } → { account }
 */
const router = require('express').Router();
const accounts = require('../controllers/accounts.controller');

router.get('/accounts', accounts.list);
router.post('/accounts', accounts.save);
router.patch('/accounts/:id', accounts.setStatus);

module.exports = router;
