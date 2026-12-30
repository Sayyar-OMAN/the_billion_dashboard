/**
 * Staff session (cookie tb_session = signed "<user id>:<session version>").
 *  - loadStaff: sets req.user (or null) on every /api call
 *  - requireStaff: 401 { error: 'Signed out' } without a signed-in staff member
 *  - requireStaffPage: same for pages (/export/*) → redirect to /login
 *  - sessionCookie(user) / clearedCookie(): the Set-Cookie header values
 */
const auth = require('../lib/auth');
const appCfg = require('../config/app');
const authService = require('../services/auth.service');
const asyncHandler = require('./asyncHandler');

const COOKIE = 'tb_session';
const isProd = process.env.NODE_ENV === 'production';
const cookieOpts = maxAgeSec => `Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${isProd ? '; Secure' : ''}`;
const sessionCookie = u => `${COOKIE}=${auth.makeToken(authService.sessionOf(u), appCfg.sessionHours)}; ${cookieOpts(appCfg.sessionHours * 3600)}`;
const clearedCookie = () => `${COOKIE}=; ${cookieOpts(0)}`;

const staffFromCookie = req => authService.staffFromToken(auth.readToken(auth.parseCookies(req)[COOKIE]));

const loadStaff = asyncHandler(async (req, res, next) => {
  req.user = await staffFromCookie(req);
  next();
});

const requireStaff = (req, res, next) => {
  if (!req.user) return res.status(401).json({ ok: false, error: 'Signed out' });
  next();
};

const requireStaffPage = asyncHandler(async (req, res, next) => {
  req.user = await staffFromCookie(req);
  if (!req.user) return res.redirect((res.locals.base || '') + '/login');
  next();
});

module.exports = { COOKIE, sessionCookie, clearedCookie, loadStaff, requireStaff, requireStaffPage };
