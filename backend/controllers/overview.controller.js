/** Overview page. */
const overviewService = require('../services/overview.service');
const { read } = require('../middleware/handle');

const overview = read(async () => ({ o: await overviewService.overview() }));

module.exports = { overview };
