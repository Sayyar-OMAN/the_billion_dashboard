/** Contact messages. */
const messagesService = require('../services/messages.service');
const { read, act } = require('../middleware/handle');

const list = read(async () => ({ m: await messagesService.messages() }));
const setDone = act(req => messagesService.setDone(req.params.id, req.body?.done));

module.exports = { list, setDone };
