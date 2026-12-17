'use strict';
/** Verifies each security control listed in docs/security.md. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, VALID_REQUEST } = require('./helpers');

let ctx;
test.afterEach(() => ctx && ctx.cleanup());

test('passwords are stored as bcrypt hashes, never in plain text', () => {
  ctx = setup();
  const users = ctx.db.prepare('SELECT password_hash FROM users').all();
  for (const u of users) {
    assert.match(u.password_hash, /^\$2[aby]\$10\$/);
    assert.ok(!u.password_hash.includes('FarmFix2026!'));
  }
});

test('session tokens are stored hashed (SHA-256), not as the cookie value', async () => {
  ctx = setup();
  const res = await ctx.request().post('/api/login').send({ username: 'manager', password: 'FarmFix2026!' });
  const token = /ffh_session=([0-9a-f]+)/.exec(res.headers['set-cookie'][0])[1];
  const stored = ctx.db.prepare('SELECT token_hash FROM sessions').all().map((r) => r.token_hash);
  assert.equal(stored.length, 1);
  assert.notEqual(stored[0], token);
  assert.equal(stored[0].length, 64);
});

test('forged / expired session cookie -> 401', async () => {
  ctx = setup();
  const forged = await ctx.request().get('/api/requests').set('Cookie', 'ffh_session=' + 'a'.repeat(64));
  assert.equal(forged.status, 401);
  const agent = await ctx.login('manager');
  ctx.clock.now = new Date(ctx.clock.now.getTime() + 9 * 3600 * 1000); // past the 8 h session lifetime
  assert.equal((await agent.get('/api/requests')).status, 401);
});

test('SQL injection in search text is treated as data (parameterized query)', async () => {
  ctx = setup();
  const agent = await ctx.login('worker.omar');
  const inj = await agent.get('/api/requests').query({ q: "' OR 1=1 --", status: 'all' });
  assert.equal(inj.status, 200);
  assert.deepEqual(inj.body, []); // did NOT return everyone's rows
  const drop = await agent.get('/api/requests').query({ q: "x'); DROP TABLE requests; --" });
  assert.equal(drop.status, 200);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) n FROM requests').get().n, 12); // table still there
});

test('SQL injection in login is harmless', async () => {
  ctx = setup();
  const res = await ctx.request().post('/api/login').send({ username: "manager' --", password: 'x' });
  assert.equal(res.status, 401);
});

test('LIKE wildcards in search are escaped ("%" matches literally)', async () => {
  ctx = setup();
  const agent = await ctx.login('manager');
  // Unescaped, '%' would match all 12 rows. Escaped, it matches only text that really contains "%":
  // seed request #2 ("...reports 0% even right after watering").
  const res = await agent.get('/api/requests').query({ q: '%', status: 'all' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((r) => r.id), [2]);
});

test('XSS payload is stored and returned as plain text (rendered with textContent in the UI)', async () => {
  ctx = setup();
  const agent = await ctx.login('worker.omar');
  const payload = '<img src=x onerror=alert(1)> pump broke badly';
  const res = await agent.post('/api/requests').send({ ...VALID_REQUEST, description: payload });
  assert.equal(res.status, 201);
  assert.equal(res.body.description, payload);
  assert.equal(res.headers['content-type'].startsWith('application/json'), true);
});

test('front-end never uses innerHTML / insertAdjacentHTML with data', () => {
  const fs = require('fs');
  const path = require('path');
  const dir = path.join(__dirname, '..', 'src', 'public', 'js');
  for (const file of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(src), file);
  }
});

test('security headers are set by helmet (CSP, nosniff, frame protection) and x-powered-by is hidden', async () => {
  ctx = setup();
  const res = await ctx.request().get('/');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.ok(res.headers['x-frame-options'] || /frame-ancestors/.test(res.headers['content-security-policy']));
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('login rate limiting: the attempt after the limit -> 429', async () => {
  ctx = setup({ loginRateLimit: 3 });
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await ctx.request().post('/api/login').send({ username: 'manager', password: 'wrong' })).status, 401);
  }
  const blocked = await ctx.request().post('/api/login').send({ username: 'manager', password: 'FarmFix2026!' });
  assert.equal(blocked.status, 429);
});

test('broken access control: role comes from the server session, not from the request body', async () => {
  ctx = setup();
  const omar = await ctx.login('worker.omar');
  const res = await omar.patch('/api/requests/2/assign').send({ technician_id: 2, role: 'manager' });
  assert.equal(res.status, 403);
  const peek = await omar.get('/api/requests').query({ status: 'all', requester_id: 5 });
  assert.ok(peek.body.every((r) => r.requester_id === ctx.ids['worker.omar']));
});

test('oversized JSON body -> 413', async () => {
  ctx = setup();
  const agent = await ctx.login('worker.omar');
  const res = await agent.post('/api/requests').send({ ...VALID_REQUEST, description: 'x'.repeat(20000) });
  assert.equal(res.status, 413);
});

test('no secrets committed: .env is git-ignored and only .env.example is present', () => {
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const ignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(ignore, /^\.env$/m);
  assert.ok(fs.existsSync(path.join(root, '.env.example')));
});
