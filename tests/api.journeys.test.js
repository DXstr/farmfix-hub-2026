'use strict';
/**
 * End-to-end API tests for the three required journeys (positive AND negative cases).
 * Every "success" test also checks the stored data, not only the HTTP status.
 *
 * Seed (see db/seed.js): users 1 manager, 2 tech.tarek, 3 tech.salma, 4 worker.omar, 5 worker.nour.
 * Requests 1..12; worker.omar owns 1,2,5,7,9,11; tech.tarek is assigned 1,4,8,11; tech.salma 3,5,9.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, VALID_REQUEST } = require('./helpers');

let ctx;
test.beforeEach(() => { ctx = setup(); });
test.afterEach(() => ctx.cleanup());

const row = (id) => ctx.db.prepare('SELECT * FROM requests WHERE id = ?').get(id);
const history = (id) => ctx.db.prepare('SELECT * FROM status_history WHERE request_id = ? ORDER BY id').all(id);

// ---------------- Authentication ----------------
test('login: valid credentials -> 200, user without password hash, httpOnly session cookie', async () => {
  const res = await ctx.request().post('/api/login').send({ username: 'manager', password: 'FarmFix2026!' });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body.user).sort(), ['display_name', 'id', 'role', 'username']);
  const cookie = res.headers['set-cookie'][0];
  assert.match(cookie, /^ffh_session=[0-9a-f]{64};/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
});

test('login: wrong password and unknown user -> same 401 message; missing fields -> 400', async () => {
  const wrong = await ctx.request().post('/api/login').send({ username: 'manager', password: 'nope' });
  const unknown = await ctx.request().post('/api/login').send({ username: 'ghost', password: 'nope' });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.error, unknown.body.error);
  const missing = await ctx.request().post('/api/login').send({});
  assert.equal(missing.status, 400);
  assert.equal(missing.body.details.length, 2);
});

test('logout ends the session (subsequent call -> 401)', async () => {
  const agent = await ctx.login('manager');
  assert.equal((await agent.post('/api/logout')).status, 204);
  assert.equal((await agent.get('/api/requests')).status, 401);
});

// ---------------- J1 Browse / discover ----------------
test('J1: no session -> 401 on every data route', async () => {
  for (const path of ['/api/requests', '/api/requests/1', '/api/summary']) {
    assert.equal((await ctx.request().get(path)).status, 401, path);
  }
});

test('J1: manager sees all 12 requests; sorted by priority score descending', async () => {
  const agent = await ctx.login('manager');
  const res = await agent.get('/api/requests?status=all');
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 12);
  assert.equal(res.headers['x-total-count'], '12');
  const scores = res.body.map((r) => r.priority_score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
});

test('J1: role scoping — requester sees only own, technician only assigned', async () => {
  const omar = await ctx.login('worker.omar');
  const mine = (await omar.get('/api/requests?status=all')).body;
  assert.deepEqual(mine.map((r) => r.id).sort((a, b) => a - b), [1, 2, 5, 7, 9, 11]);
  assert.ok(mine.every((r) => r.requester_id === ctx.ids['worker.omar']));

  const tarek = await ctx.login('tech.tarek');
  const work = (await tarek.get('/api/requests?status=all')).body;
  assert.deepEqual(work.map((r) => r.id).sort((a, b) => a - b), [1, 4, 8, 11]);
});

test('J1: combined filters status=open & priority=critical & q=pump return only matching rows', async () => {
  const agent = await ctx.login('manager');
  const res = await agent.get('/api/requests?status=open&priority=critical&q=pump');
  assert.equal(res.status, 200);
  assert.ok(res.body.length >= 1);
  for (const r of res.body) {
    assert.ok(!['resolved', 'closed'].includes(r.status));
    assert.equal(r.priority_level, 'critical');
    assert.match(`${r.description} ${r.location} ${r.crop} ${r.asset_type}`.toLowerCase(), /pump/);
  }
  // cross-check against the database directly (a 200 alone does not prove correctness)
  const expected = ctx.db.prepare(`SELECT id FROM requests WHERE status NOT IN ('resolved','closed') AND priority_level='critical'
     AND (description LIKE '%pump%' OR location LIKE '%pump%' OR crop LIKE '%pump%' OR asset_type LIKE '%pump%') ORDER BY id`).all().map((r) => r.id);
  assert.deepEqual(res.body.map((r) => r.id).sort((a, b) => a - b), expected);
});

test('J1: asset filter and an empty result', async () => {
  const agent = await ctx.login('manager');
  const gateways = (await agent.get('/api/requests?status=all&asset_type=gateway')).body;
  assert.ok(gateways.length >= 1 && gateways.every((r) => r.asset_type === 'gateway'));
  const none = await agent.get('/api/requests?q=zzzz-no-such-thing');
  assert.equal(none.status, 200);
  assert.deepEqual(none.body, []);
});

test('J1: invalid filter values -> 400 with details', async () => {
  const agent = await ctx.login('manager');
  const res = await agent.get('/api/requests?status=bogus&sort=random');
  assert.equal(res.status, 400);
  assert.equal(res.body.details.length, 2);
});

test('J1: GET /api/requests/:id -> 200 with history; unknown id -> 404; not yours -> 403', async () => {
  const omar = await ctx.login('worker.omar');
  const ok = await omar.get('/api/requests/1');
  assert.equal(ok.status, 200);
  assert.ok(Array.isArray(ok.body.history) && ok.body.history.length === 3);
  assert.equal((await omar.get('/api/requests/9999')).status, 404);
  assert.equal((await omar.get('/api/requests/abc')).status, 404);
  assert.equal((await omar.get('/api/requests/3')).status, 403); // belongs to worker.nour
});

test('J1: overdue flag is derived from the deadline and the clock', async () => {
  const agent = await ctx.login('manager');
  const before = (await agent.get('/api/requests/2')).body; // reported 2 h before FIXED_NOW, critical => 4 h deadline
  assert.equal(before.overdue, false);
  ctx.clock.now = new Date(ctx.clock.now.getTime() + 3 * 3600 * 1000); // +3 h => 1 h past the deadline
  const after = (await agent.get('/api/requests/2')).body;
  assert.equal(after.overdue, true);
});

// ---------------- J2 Create / submit ----------------
test('J2: valid report -> 201, server-computed priority, stored row + first history entry', async () => {
  const agent = await ctx.login('worker.omar');
  const res = await agent.post('/api/requests').send(VALID_REQUEST);
  assert.equal(res.status, 201);
  assert.equal(res.headers.location, `/api/requests/${res.body.id}`);
  assert.equal(res.body.priority_score, 9);
  assert.equal(res.body.priority_level, 'critical');
  assert.equal(res.body.status, 'new');
  assert.equal(res.body.deadline_hours, 4);

  const stored = row(res.body.id);
  assert.equal(stored.priority_score, 9);
  assert.equal(stored.requester_id, ctx.ids['worker.omar']);
  assert.equal(stored.deadline_at, '2026-12-01T14:00:00.000Z');
  const h = history(res.body.id);
  assert.equal(h.length, 1);
  assert.equal(h[0].to_status, 'new');
});

test('J2: tampered priority/status/requester fields from the browser are ignored', async () => {
  const agent = await ctx.login('worker.omar');
  const res = await agent.post('/api/requests').send({
    ...VALID_REQUEST, urgency: 'low', asset_type: 'other', growth_stage: 'seedling',
    priority_score: 9, priority_level: 'critical', status: 'resolved', requester_id: 1,
  });
  assert.equal(res.status, 201);
  const stored = row(res.body.id);
  assert.equal(stored.priority_score, 3);
  assert.equal(stored.priority_level, 'low');
  assert.equal(stored.status, 'new');
  assert.equal(stored.requester_id, ctx.ids['worker.omar']);
});

test('J2: input is trimmed before length checks and storage', async () => {
  const agent = await ctx.login('worker.omar');
  const res = await agent.post('/api/requests').send({ ...VALID_REQUEST, location: '   Plot 7   ' });
  assert.equal(res.status, 201);
  assert.equal(row(res.body.id).location, 'Plot 7');
  const tooShort = await agent.post('/api/requests').send({ ...VALID_REQUEST, location: 'Plot 8', description: '   short text      ' });
  assert.equal(tooShort.status, 400);
});

test('J2: invalid input -> 400 with one error per field, nothing stored', async () => {
  const agent = await ctx.login('worker.omar');
  const count = () => ctx.db.prepare('SELECT COUNT(*) AS n FROM requests').get().n;
  const before = count();
  const cases = [
    [{ ...VALID_REQUEST, description: '' }, 'description'],
    [{ ...VALID_REQUEST, description: 'too short' }, 'description'],
    [{ ...VALID_REQUEST, description: 'x'.repeat(501) }, 'description'],
    [{ ...VALID_REQUEST, urgency: 'urgent' }, 'urgency'],
    [{ ...VALID_REQUEST, location: undefined }, 'location'],
    [{ ...VALID_REQUEST, location: 'L' }, 'location'],
    [{ ...VALID_REQUEST, asset_type: 'tractor-beam' }, 'asset_type'],
    [{ ...VALID_REQUEST, growth_stage: 'ripe' }, 'growth_stage'],
    [{ ...VALID_REQUEST, crop: 42 }, 'crop'],
  ];
  for (const [body, field] of cases) {
    const res = await agent.post('/api/requests').send(body);
    assert.equal(res.status, 400, field);
    assert.deepEqual(res.body.details.map((d) => d.field), [field]);
  }
  assert.equal(count(), before);
});

test('J2: malformed JSON -> 400 (controlled error, no stack trace)', async () => {
  const agent = await ctx.login('worker.omar');
  const res = await agent.post('/api/requests').set('Content-Type', 'application/json').send('{"location": ');
  assert.equal(res.status, 400);
  assert.deepEqual(res.body, { error: 'Malformed JSON body.' });
});

test('J2: duplicate open request for same asset in same field -> 409 (case-insensitive)', async () => {
  const agent = await ctx.login('worker.omar');
  assert.equal((await agent.post('/api/requests').send(VALID_REQUEST)).status, 201);
  const dup = await agent.post('/api/requests').send({ ...VALID_REQUEST, location: 'test field z' });
  assert.equal(dup.status, 409);
  // a different asset in the same field is fine
  assert.equal((await agent.post('/api/requests').send({ ...VALID_REQUEST, asset_type: 'valve' })).status, 201);
});

test('J2: no session -> 401', async () => {
  assert.equal((await ctx.request().post('/api/requests').send(VALID_REQUEST)).status, 401);
});

test('J2: the record survives a restart (new DB connection + new app on the same file)', async () => {
  const { openDatabase } = require('../src/server/db');
  const { createApp } = require('../src/server/app');
  const supertest = require('supertest');
  const agent = await ctx.login('worker.omar');
  const created = (await agent.post('/api/requests').send(VALID_REQUEST)).body;
  ctx.db.close(); // "stop the server"

  const db2 = openDatabase(ctx.dbPath); // "start it again"
  const app2 = createApp({ db: db2, logErrors: false });
  const agent2 = supertest.agent(app2);
  await agent2.post('/api/login').send({ username: 'worker.omar', password: 'FarmFix2026!' });
  const res = await agent2.get(`/api/requests/${created.id}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.description, VALID_REQUEST.description);
  assert.equal(res.body.priority_score, 9);
  db2.close();
});

// ---------------- J3 Review / update ----------------
test('J3: full workflow new -> assigned -> in_progress -> resolved -> closed, with stored history', async () => {
  const manager = await ctx.login('manager');
  const tarek = await ctx.login('tech.tarek');
  const id = 2; // new, unassigned

  const a = await manager.patch(`/api/requests/${id}/assign`).send({ technician_id: ctx.ids['tech.tarek'] });
  assert.equal(a.status, 200);
  assert.equal(row(id).status, 'assigned');
  assert.equal(row(id).assignee_id, ctx.ids['tech.tarek']);

  assert.equal((await tarek.patch(`/api/requests/${id}/status`).send({ status: 'in_progress' })).status, 200);
  assert.equal(row(id).status, 'in_progress');

  const resolved = await tarek.patch(`/api/requests/${id}/status`).send({ status: 'resolved', note: 'Recalibrated the probe and replaced connector.' });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.body.overdue, false);
  assert.equal(row(id).status, 'resolved');
  assert.equal(row(id).resolution_note, 'Recalibrated the probe and replaced connector.');
  assert.ok(row(id).resolved_at);

  assert.equal((await manager.patch(`/api/requests/${id}/status`).send({ status: 'closed' })).status, 200);
  assert.deepEqual(history(id).map((h) => h.to_status), ['new', 'assigned', 'in_progress', 'resolved', 'closed']);
});

test('J3: resolving clears the Overdue flag and lowers the summary counters', async () => {
  const manager = await ctx.login('manager');
  const tarek = await ctx.login('tech.tarek');
  const before = (await manager.get('/api/summary')).body;
  const r1 = (await manager.get('/api/requests/1')).body; // in_progress, overdue (6 h old, 4 h deadline)
  assert.equal(r1.overdue, true);
  await tarek.patch('/api/requests/1/status').send({ status: 'resolved', note: 'Replaced pump bearing.' });
  const after = (await manager.get('/api/summary')).body;
  assert.equal((await manager.get('/api/requests/1')).body.overdue, false);
  assert.equal(after.open, before.open - 1);
  assert.equal(after.overdue, before.overdue - 1);
  assert.equal(after.critical, before.critical - 1);
});

test('J3: access control — other technician and requester get 403, nothing changes', async () => {
  const salma = await ctx.login('tech.salma');
  const omar = await ctx.login('worker.omar');
  // request 4 is assigned to tech.tarek
  assert.equal((await salma.patch('/api/requests/4/status').send({ status: 'in_progress' })).status, 403);
  assert.equal((await omar.patch('/api/requests/1/status').send({ status: 'resolved', note: 'I fixed it myself' })).status, 403);
  assert.equal((await omar.patch('/api/requests/2/assign').send({ technician_id: 2 })).status, 403);
  assert.equal((await salma.patch('/api/requests/2/assign').send({ technician_id: 3 })).status, 403);
  assert.equal(row(4).status, 'assigned');
  assert.equal(row(1).status, 'in_progress');
  assert.equal(row(2).status, 'new');
});

test('J3: manager cannot do the technician steps (only the assigned technician progresses work)', async () => {
  const manager = await ctx.login('manager');
  assert.equal((await manager.patch('/api/requests/4/status').send({ status: 'in_progress' })).status, 403);
});

test('J3: illegal jumps -> 409 (skip a step, go backwards, close an open request)', async () => {
  const tarek = await ctx.login('tech.tarek');
  const manager = await ctx.login('manager');
  assert.equal((await tarek.patch('/api/requests/4/status').send({ status: 'resolved', note: 'Skipping a step' })).status, 409); // assigned -> resolved
  assert.equal((await tarek.patch('/api/requests/1/status').send({ status: 'in_progress' })).status, 409); // already in progress
  assert.equal((await manager.patch('/api/requests/1/status').send({ status: 'closed' })).status, 409); // in_progress -> closed
  assert.equal((await manager.patch('/api/requests/1/assign').send({ technician_id: 3 })).status, 409); // reassign while in progress
  assert.equal(row(4).status, 'assigned');
  assert.equal(row(1).status, 'in_progress');
});

test('J3: resolving without a note -> 400; invalid status value -> 400; invalid technician -> 400', async () => {
  const tarek = await ctx.login('tech.tarek');
  const manager = await ctx.login('manager');
  assert.equal((await tarek.patch('/api/requests/1/status').send({ status: 'resolved' })).status, 400);
  assert.equal((await tarek.patch('/api/requests/1/status').send({ status: 'resolved', note: '   ' })).status, 400);
  assert.equal((await tarek.patch('/api/requests/1/status').send({ status: 'done' })).status, 400);
  assert.equal((await manager.patch('/api/requests/2/assign').send({ technician_id: ctx.ids['worker.omar'] })).status, 400);
  assert.equal((await manager.patch('/api/requests/2/assign').send({})).status, 400);
  assert.equal(row(1).status, 'in_progress');
  assert.equal(row(2).status, 'new');
});

test('J3: unknown request -> 404 on assign and status', async () => {
  const manager = await ctx.login('manager');
  assert.equal((await manager.patch('/api/requests/999/assign').send({ technician_id: 2 })).status, 404);
  assert.equal((await manager.patch('/api/requests/999/status').send({ status: 'closed' })).status, 404);
});

test('J3: manager reopens a resolved request -> back to assigned technician', async () => {
  const manager = await ctx.login('manager');
  const res = await manager.patch('/api/requests/5/status').send({ status: 'assigned', note: 'Gateway dropped again last night' });
  assert.equal(res.status, 200);
  assert.equal(row(5).status, 'assigned');
  assert.equal(row(5).resolved_at, null);
  assert.equal(history(5).at(-1).from_status, 'resolved');
});

// ---------------- DELETE (withdraw) ----------------
test('DELETE: requester withdraws own New request -> 204 and the row is gone (history cascades)', async () => {
  const omar = await ctx.login('worker.omar');
  assert.equal((await omar.delete('/api/requests/2')).status, 204);
  assert.equal(row(2), undefined);
  assert.equal(history(2).length, 0);
  assert.equal((await omar.get('/api/requests/2')).status, 404);
});

test('DELETE: not New -> 409; someone else -> 403; manager -> 403; unknown -> 404', async () => {
  const omar = await ctx.login('worker.omar');
  const nour = await ctx.login('worker.nour');
  const manager = await ctx.login('manager');
  assert.equal((await omar.delete('/api/requests/1')).status, 409); // in progress
  assert.equal((await nour.delete('/api/requests/2')).status, 403); // omar's
  assert.equal((await manager.delete('/api/requests/2')).status, 403);
  assert.equal((await omar.delete('/api/requests/9999')).status, 404);
  assert.ok(row(1) && row(2));
});

// ---------------- Summary ----------------
test('summary counts equal a direct count of the stored data', async () => {
  const manager = await ctx.login('manager');
  const s = (await manager.get('/api/summary')).body;
  const open = ctx.db.prepare(`SELECT COUNT(*) n FROM requests WHERE status NOT IN ('resolved','closed')`).get().n;
  const critical = ctx.db.prepare(`SELECT COUNT(*) n FROM requests WHERE status NOT IN ('resolved','closed') AND priority_level='critical'`).get().n;
  const overdue = ctx.db.prepare(`SELECT COUNT(*) n FROM requests WHERE status NOT IN ('resolved','closed') AND deadline_at < ?`).get(ctx.clock.now.toISOString()).n;
  assert.equal(s.total, 12);
  assert.equal(s.open, open);
  assert.equal(s.critical, critical);
  assert.equal(s.overdue, overdue);
});

test('unknown API route -> JSON 404', async () => {
  const res = await ctx.request().get('/api/nothing-here');
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'API route not found.');
});
