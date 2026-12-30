/** Fleet: car list, add / edit a car. */
const fleetService = require('../services/fleet.service');
const { read, act } = require('../middleware/handle');

const fleet = read(async () => ({ f: await fleetService.fleet() }));
const addCar = act(req => fleetService.addCar(req.body || {}));
const editCar = act(req => fleetService.editCar(req.params.id, req.body || {}));

module.exports = { fleet, addCar, editCar };
