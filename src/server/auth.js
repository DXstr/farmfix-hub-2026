'use strict';
/**
 * Session-cookie authentication.
 *  - Passwords are stored as bcrypt hashes (bcryptjs, cost 10) and never returned by the API.
 *  - On login a 256-bit random token is sent in an httpOnly, SameSite=Strict cookie; only its SHA-256
 *    hash is stored in the `sessions` table, so a leaked database does not leak usable sessions.
 *  - The user's role is always read from the server-side session, never from the browser.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const COOKIE_NAME = 'ffh_session';

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const val = part.slice(i + 1).trim();
    try { out[key] = decodeURIComponent(val); } catch { out[key] = val; }
  }
  return out;
}

function cookieHeader(value, { maxAgeSeconds, secure }) {
  const parts = [`${COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeconds}`];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

// Used when the username does not exist, so the response time is similar to a wrong password
// (prevents user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

async function verifyPassword(user, password) {
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  return Boolean(user) && ok;
}

/** Express middleware: attaches req.user from the session cookie, or replies 401. */
function requireAuth(req, res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) {
    const { repo, now } = req.app.locals;
    const tokenHash = hashToken(token);
    const row = repo.findSessionUser(tokenHash);
    if (row && Date.parse(row.expires_at) > now().getTime()) {
      req.user = { id: row.id, username: row.username, display_name: row.display_name, role: row.role };
      req.sessionTokenHash = tokenHash;
      return next();
    }
    if (row) repo.deleteSession(tokenHash);
  }
  return res.status(401).json({ error: 'You must be logged in.' });
}

/** Express middleware factory: only the listed roles may continue, everyone else gets 403. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Your role is not allowed to perform this action.' });
    }
    return next();
  };
}

module.exports = { COOKIE_NAME, hashToken, parseCookies, cookieHeader, verifyPassword, requireAuth, requireRole };
