/** Payments, driver payouts, CSV export. */
const paymentsService = require('../services/payments.service');
const asyncHandler = require('../middleware/asyncHandler');
const { read, act } = require('../middleware/handle');

const list = read(async () => ({ p: await paymentsService.payments() }));
const payout = act(req => paymentsService.recordPayout(req.user));

const exportCsv = asyncHandler(async (req, res) => {
  const { filename, csv } = await paymentsService.paymentsCsv(req.query.lang);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

module.exports = { list, payout, exportCsv };
