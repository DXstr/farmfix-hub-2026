'use strict';
/** Shared test setup: a fresh seeded SQLite file per test file, an app with a controllable clock. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { openDatabase } = require('../src/server/db');
const { createApp } = require('../src/server/app');
const { seed, DEMO_PASSWORD } = require('../db/seed');

const FIXED_NOW = new Date('2026-12-01T10:00:00.000Z');

function setup({ loginRateLimit = 1000 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farmfix-test-'));
  const dbPath = path.join(dir, 'test.db');
  const db = openDatabase(dbPath);
  const ids = seed(db, FIXED_NOW);
  const clock = { now: new Date(FIXED_NOW) };
  const app = createApp({ db, now: () => clock.now, loginRateLimit, logErrors: false });

  async function login(username, password = DEMO_PASSWORD) {
    const agent = request.agent(app);
    const res = await agent.post('/api/login').send({ username, password });
    if (res.status !== 200) throw new Error(`login failed for ${username}: ${res.status}`);
    return agent;
  }

  function cleanup() {
    try { db.close(); } catch { /* already closed */ }
    fs.rmSync(dir, { recursive: true, force: true });
  }

  return { app, db, dbPath, dir, ids, clock, login, cleanup, request: () => request(app) };
}

const VALID_REQUEST = Object.freeze({
  location: 'Test Field Z',
  asset_type: 'irrigation_pump',
  crop: 'Strawberry',
  growth_stage: 'flowering',
  urgency: 'high',
  description: 'Pump trips the breaker every few minutes during irrigation.',
});

module.exports = { setup, FIXED_NOW, VALID_REQUEST, DEMO_PASSWORD };
