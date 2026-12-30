/** Staff sign-in / sign-out, who am I, change password. */
const authService = require('../services/auth.service');
const asyncHandler = require('../middleware/asyncHandler');
const { sessionCookie, clearedCookie } = require('../middleware/auth');
const { read, act } = require('../middleware/handle');

const login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const r = await authService.login(req.ip, email, String(req.body?.password || ''));
  if (r.error) return res.status(r.status).json({ ok: false, error: r.error });
  res.setHeader('Set-Cookie', sessionCookie(r.user));
  res.json({ ok: true, user: authService.publicUser(r.user) });
});

const logout = asyncHandler(async (req, res) => {
  if (req.user) await authService.endSessions(req.user); // the old cookie stops working everywhere, even if someone kept a copy
  res.setHeader('Set-Cookie', clearedCookie());
  res.json({ ok: true });
});

const me = read(req => ({ user: authService.publicUser(req.user) }));

// other sessions of this user end; this browser gets a fresh cookie and stays signed in
const changePassword = act(async (req, res) => {
  const u = await authService.changePassword(req.user, req.body || {});
  res.setHeader('Set-Cookie', sessionCookie(u));
  return {};
});

module.exports = { login, logout, me, changePassword };
