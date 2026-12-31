/** Promotion codes. */
const promosService = require('../services/promos.service');
const { read, act } = require('../middleware/handle');

const list = read(async () => ({ p: await promosService.promos() }));
const save = act(req => promosService.savePromo(req.body || {}));
const update = act(req => promosService.updatePromo(req.params.code, req.body || {}));
const toggle = act(req => promosService.togglePromo(req.params.code, req.body?.live));
const remove = act(req => promosService.deletePromo(req.params.code));

module.exports = { list, save, update, toggle, remove };
