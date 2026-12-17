'use strict';
/**
 * Builds the Express application. Kept separate from server.js so tests can create an app
 * against a throw-away database without opening a network port.
 */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const { createRepository } = require('./repository');
const { authRoutes } = require('./routes/auth');
const { requestRoutes, summaryRoutes } = require('./routes/requests');

/**
 * @param {object} options
 * @param {import('better-sqlite3').Database} options.db
 * @param {() => Date} [options.now]   injectable clock (tests use it to check overdue logic)
 * @param {number} [options.loginRateLimit]
 * @param {boolean} [options.logErrors]
 */
function createApp({
  db,
  now = () => new Date(),
  loginRateLimit = config.LOGIN_RATE_LIMIT,
  loginRateWindowMin = config.LOGIN_RATE_WINDOW_MIN,
  sessionTtlHours = config.SESSION_TTL_HOURS,
  cookieSecure = config.COOKIE_SECURE,
  logErrors = true,
} = {}) {
  const app = express();
  app.locals.repo = createRepository(db);
  app.locals.now = now;

  app.disable('x-powered-by');
  app.use(helmet()); // security headers: CSP, X-Content-Type-Options, frame-ancestors, etc.
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', authRoutes({ loginRateLimit, loginRateWindowMin, sessionTtlHours, cookieSecure }));
  app.use('/api/requests', requestRoutes());
  app.use('/api/summary', summaryRoutes());

  // Unknown API route -> controlled JSON 404 (not an HTML page).
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Controlled error handler: malformed JSON -> 400, oversized body -> 413, anything else -> 500
  // without leaking a stack trace to the client.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
    if (logErrors) console.error(err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

module.exports = { createApp };
