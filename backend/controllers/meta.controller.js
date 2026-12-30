/** Health check and the settings the dashboard needs (no secrets). */
const db = require('../lib/db');
const appCfg = require('../config/app');
const asyncHandler = require('../middleware/asyncHandler');
const { read } = require('../middleware/handle');

const health = asyncHandler(async (req, res) => { await db.one('SELECT 1 x'); res.json({ ok: true, service: 'dashboard', db: process.env.DB_NAME }); });

const config = read(() => ({
  websiteUrl: process.env.WEBSITE_URL || '', name: appCfg.name, currency: appCfg.currency, vatRate: appCfg.vatRate, driverShare: appCfg.driverShare,
  timezone: appCfg.timezone, googleMapsKey: appCfg.googleMapsKey, mapCenter: appCfg.mapCenter
}));

module.exports = { health, config };
