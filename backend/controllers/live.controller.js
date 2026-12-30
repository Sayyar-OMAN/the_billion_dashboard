/** Polling: new bookings, menu badges. */
const liveService = require('../services/live.service');
const { read } = require('../middleware/handle');

const live = read(req => liveService.live(String(req.query.since || '')));
const badges = read(() => liveService.badges());

module.exports = { live, badges };
