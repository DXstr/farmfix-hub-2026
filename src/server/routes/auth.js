'use strict';
const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { COOKIE_NAME, hashToken, cookieHeader, verifyPassword, requireAuth, requireRole } = require('../auth');

function authRoutes({ loginRateLimit, loginRateWindowMin, sessionTtlHours, cookieSecure }) {
  const router = express.Router();

  // Brute-force protection: at most `loginRateLimit` FAILED login attempts per IP per window -> 429.
  const loginLimiter = rateLimit({
    windowMs: loginRateWindowMin * 60 * 1000,
    limit: loginRateLimit,
    skipSuccessfulRequests: true, // only failed attempts count, so normal logins never lock users out
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please wait and try again.' },
  });

  // POST /api/login  -> 200 {user} | 400 missing fields | 401 wrong credentials | 429 rate limited
  router.post('/login', loginLimiter, async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      const errors = [];
      if (typeof username !== 'string' || !username.trim()) errors.push({ field: 'username', message: 'Username is required.' });
      if (typeof password !== 'string' || !password) errors.push({ field: 'password', message: 'Password is required.' });
      if (errors.length) return res.status(400).json({ error: 'Validation failed.', details: errors });

      const { repo, now } = req.app.locals;
      const user = repo.findUserByUsername(username.trim());
      if (!(await verifyPassword(user, password))) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }
      const token = crypto.randomBytes(32).toString('hex');
      const expires = new Date(now().getTime() + sessionTtlHours * 3600 * 1000);
      repo.deleteExpiredSessions(now().toISOString());
      repo.createSession(hashToken(token), user.id, expires.toISOString());
      res.setHeader('Set-Cookie', cookieHeader(token, { maxAgeSeconds: sessionTtlHours * 3600, secure: cookieSecure }));
      return res.status(200).json({ user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role } });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/logout -> 204
  router.post('/logout', requireAuth, (req, res) => {
    req.app.locals.repo.deleteSession(req.sessionTokenHash);
    res.setHeader('Set-Cookie', cookieHeader('', { maxAgeSeconds: 0, secure: cookieSecure }));
    res.status(204).end();
  });

  // GET /api/me -> 200 {user} | 401  (lets the page restore a session after reload)
  router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

  // GET /api/technicians -> 200 [...] (manager only; feeds the "assign" drop-down)
  router.get('/technicians', requireAuth, requireRole('manager'), (req, res) => {
    res.json(req.app.locals.repo.listTechnicians());
  });

  return router;
}

module.exports = { authRoutes, COOKIE_NAME };
