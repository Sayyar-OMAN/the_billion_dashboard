/** Prices. */
const pricingService = require('../services/pricing.service');
const { read, act } = require('../middleware/handle');

const get = read(async () => ({ pricing: await pricingService.loadPricing() }));
const save = act(async req => ({ pricing: await pricingService.savePricing(req.body || {}) }));

module.exports = { get, save };
