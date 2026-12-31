/**
 * Business accounts.
 *   GET    /api/accounts       → { a: { list, kpi } }
 *   POST   /api/accounts       { name, contact, email, billing, creditLimit, discount, booker } → { account }
 *   PUT    /api/accounts/:id   { name, contact, email, billing, creditLimit, discount, bookers } → { account }
 *                              (bookers: "Name, Name" or [{ name, mobile }]; status is not changed here)
 *   PATCH  /api/accounts/:id   { live } → { account }
 *   DELETE /api/accounts/:id   {} → { deleted }   (409 when the company has bookings: pause it instead)
 */
const router = require('express').Router();
const accounts = require('../controllers/accounts.controller');

router.get('/accounts', accounts.list);
router.post('/accounts', accounts.save);
router.put('/accounts/:id', accounts.update);
router.patch('/accounts/:id', accounts.setStatus);
router.delete('/accounts/:id', accounts.remove);

module.exports = router;
