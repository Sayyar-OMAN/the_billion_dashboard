/**
 * Downloads (mounted at /export; signed out → redirect to /login).
 *   GET /export/payments.csv?lang=en|ar
 *   GET /export/accounts/:id/statement.pdf?month=YYYY-MM&lang=en|ar   business account statement (PDF)
 */
const router = require('express').Router();
const payments = require('../controllers/payments.controller');
const statements = require('../controllers/statements.controller');

router.get('/payments.csv', payments.exportCsv);
router.get('/accounts/:id/statement.pdf', statements.statementPdf);

module.exports = router;
