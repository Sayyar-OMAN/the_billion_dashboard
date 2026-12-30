/** Dispatch: waiting bookings, assign by hand or automatically. */
const dispatchService = require('../services/dispatch.service');
const { read, act } = require('../middleware/handle');

const dispatch = read(async () => ({ d: await dispatchService.dispatch() }));
const assign = act(async req => ({ booking: await dispatchService.assign(req.body?.ref, req.body?.driverId) }));
const autoAssign = act(async () => ({ assigned: await dispatchService.autoAssign() }));

module.exports = { dispatch, assign, autoAssign };
