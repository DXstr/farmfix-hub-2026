'use strict';
/**
 * Runtime configuration from environment variables (see .env.example).
 * No secrets are stored in the repository.
 */
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');

module.exports = {
  ROOT,
  PORT: Number(process.env.PORT) || 3000,
  DB_PATH: process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(ROOT, 'data', 'farmfix.db'),
  SESSION_TTL_HOURS: Number(process.env.SESSION_TTL_HOURS) || 8,
  // Set COOKIE_SECURE=true when served over HTTPS so the session cookie is only sent on TLS.
  COOKIE_SECURE: process.env.COOKIE_SECURE === 'true',
  LOGIN_RATE_LIMIT: Number(process.env.LOGIN_RATE_LIMIT) || 10,
  LOGIN_RATE_WINDOW_MIN: Number(process.env.LOGIN_RATE_WINDOW_MIN) || 15,
};
