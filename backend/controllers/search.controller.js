/** Top-bar search. */
const searchService = require('../services/search.service');
const { read } = require('../middleware/handle');

const search = read(async req => ({ results: await searchService.search(req.query.q) }));

module.exports = { search };
