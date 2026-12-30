/**
 *   GET  /api/payments   → { p: { tx, kpi, lastPayout } }
 *   POST /api/payouts    record the driver payout that is due → { amount }
 */
const router = require('express').Router();
const payments = require('../controllers/payments.controller');

router.get('/payments', payments.list);
router.post('/payouts', payments.payout);

module.exports = router;
