/** Bookings: list, detail, new booking, status change. */
const bookingsService = require('../services/bookings.service');
const asyncHandler = require('../middleware/asyncHandler');
const { read, act } = require('../middleware/handle');

const list = read(req => bookingsService.list({ tab: req.query.tab, q: String(req.query.q || '') }));

const detail = asyncHandler(async (req, res) => {
  const d = await bookingsService.detail(String(req.params.ref));
  if (!d) return res.status(404).json({ ok: false, error: 'Booking not found' });
  res.json({ ok: true, ...d });
});

const create = act(async req => ({ booking: await bookingsService.createBooking(req.body || {}) }));
const setStatus = act(async req => ({ booking: await bookingsService.setStatus(req.params.ref, req.body?.status) }));

module.exports = { list, detail, create, setStatus };
