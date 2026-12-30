/**
 * Downloads (mounted at /export; signed out → redirect to /login).
 *   GET /export/payments.csv?lang=en|ar
 */
const router = require('express').Router();
const payments = require('../controllers/payments.controller');

router.get('/payments.csv', payments.exportCsv);

module.exports = router;
