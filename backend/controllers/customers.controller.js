/** Customers: list, passenger-app account actions. */
const customersService = require('../services/customers.service');
const { read, act } = require('../middleware/handle');

const list = read(async req => ({ c: await customersService.customers(String(req.query.q || '')) }));
const verify = act(req => customersService.verify(req.params.id, req.user));
const setPassword = act(req => customersService.setPassword(req.params.id, req.body?.password, req.user));

module.exports = { list, verify, setPassword };
