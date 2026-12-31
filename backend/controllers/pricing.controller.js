/** Prices. */
const pricingService = require('../services/pricing.service');
const { read, act } = require('../middleware/handle');

const get = read(async () => ({ pricing: await pricingService.loadPricing() }));
const save = act(async req => ({ pricing: await pricingService.savePricing(req.body || {}) }));
const details = act(async req => ({ pricing: await pricingService.saveDetails(req.params.group, req.params.id, req.body || {}) }));

module.exports = { get, save, details };
