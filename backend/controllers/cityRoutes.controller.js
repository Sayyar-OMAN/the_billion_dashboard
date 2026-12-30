/** City-to-city routes. */
const cityRoutesService = require('../services/cityRoutes.service');
const { read, act } = require('../middleware/handle');

const list = read(async () => ({ r: await cityRoutesService.routes() }));
const save = act(req => cityRoutesService.saveRoute(req.body || {}));
const toggle = act(req => cityRoutesService.toggleRoute(req.params.id, req.body?.live));

module.exports = { list, save, toggle };
