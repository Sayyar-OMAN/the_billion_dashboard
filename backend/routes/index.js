/**
 * All routes of the dashboard API (the apps' forwarded paths are mounted in app.js, before body parsing).
 *   /api/*     JSON API — the staff session is loaded on every call; everything after public.routes needs a signed-in
 *              staff member and, for changes, a JSON body (415 otherwise); unknown paths → 404 JSON
 *   /export/*  downloads — signed out → redirect to /login
 */
const express = require('express');
const { loadStaff, requireStaff, requireStaffPage } = require('../middleware/auth');
const jsonOnly = require('../middleware/jsonOnly');
const { apiNotFound } = require('../middleware/errorHandler');

const publicRoutes = require('./public.routes');
// a nested router answers OPTIONS for its own paths (200 + Allow); those calls go on to the staff guard instead
const exceptOptions = r => (req, res, next) => (req.method === 'OPTIONS' ? next() : r(req, res, next));

const api = express.Router();
api.use(loadStaff);
api.use(exceptOptions(publicRoutes));
api.use(requireStaff, jsonOnly);
api.use(require('./auth.routes'));
api.use(require('./meta.routes'));
api.use(require('./live.routes'));
api.use(require('./search.routes'));
api.use(require('./overview.routes'));
api.use(require('./bookings.routes'));
api.use(require('./dispatch.routes'));
api.use(require('./fleet.routes'));
api.use(require('./drivers.routes'));
api.use(require('./customers.routes'));
api.use(require('./pricing.routes'));
api.use(require('./payments.routes'));
api.use(require('./cityRoutes.routes'));
api.use(require('./promos.routes'));
api.use(require('./accounts.routes'));
api.use(require('./messages.routes'));
api.use(apiNotFound);

const router = express.Router();
router.use('/api', api);
router.use('/export', requireStaffPage, require('./export.routes'));

module.exports = router;
