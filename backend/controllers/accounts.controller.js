/** Business accounts. */
const accountsService = require('../services/accounts.service');
const { read, act } = require('../middleware/handle');

const list = read(async () => ({ a: await accountsService.accounts() }));
const save = act(req => accountsService.saveAccount(req.body || {}));
const update = act(req => accountsService.updateAccount(req.params.id, req.body || {}));
const setStatus = act(req => accountsService.setStatus(req.params.id, req.body?.live ? 'active' : 'paused'));
const remove = act(req => accountsService.deleteAccount(req.params.id));

module.exports = { list, save, update, setStatus, remove };
