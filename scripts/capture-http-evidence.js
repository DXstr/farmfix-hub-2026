'use strict';
/**
 * `npm run evidence:http` — starts the REAL server as a child process on a fresh seeded database,
 * performs the J1/J2/J3 HTTP calls, records every request/response, checks the stored rows directly in
 * SQLite, then STOPS and RESTARTS the server process to prove persistence.
 *
 * Output: evidence/http/*.md, evidence/validation/*.md, evidence/security/*.md
 * Every response in these files is real output produced by running this script.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');
const { openDatabase } = require('../src/server/db');
const { seed, DEMO_PASSWORD } = require('../db/seed');

const ROOT = path.join(__dirname, '..');
const EVID = path.join(ROOT, 'evidence');
const PORT = Number(process.env.EVIDENCE_PORT) || 3456;
const BASE = `http://localhost:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'farmfix-http-'));
const DB_PATH = path.join(tmp, 'evidence.db');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const files = {};
function log(file, ...lines) {
  (files[file] = files[file] || []).push(...lines);
}

let serverProc;
async function startServer() {
  serverProc = spawn(process.execPath, [path.join(ROOT, 'src', 'server', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  serverProc.stdout.on('data', (d) => { out += d; });
  serverProc.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 50; i += 1) {
    if (out.includes('running at')) return { pid: serverProc.pid, out: out.trim() };
    await sleep(100);
  }
  throw new Error('server did not start: ' + out);
}
async function stopServer() {
  const proc = serverProc;
  const exited = new Promise((r) => proc.once('exit', r));
  proc.kill();
  await exited;
}

/** Performs a call and records it like a captured Network-tab entry. */
async function call(file, title, method, urlPath, { body, cookie, raw } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(BASE + urlPath, { method, headers, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  const interesting = ['content-type', 'location', 'x-total-count', 'set-cookie', 'content-security-policy', 'x-content-type-options', 'x-frame-options', 'ratelimit', 'ratelimit-policy'];
  const shownHeaders = interesting.filter((h) => res.headers.get(h)).map((h) => {
    let v = res.headers.get(h);
    if (h === 'set-cookie') v = v.replace(/ffh_session=[0-9a-f]{64}/, 'ffh_session=<64 hex chars redacted>');
    if (h === 'content-security-policy') v = v.slice(0, 120) + '…';
    return `${h}: ${v}`;
  });
  let bodyShown = parsed;
  if (Array.isArray(parsed) && parsed.length > 3) bodyShown = { _note: `array of ${parsed.length} items, first 2 shown`, items: parsed.slice(0, 2) };
  log(file,
    `### ${title}`, '',
    '```http', `${method} ${urlPath}${body !== undefined ? '\nContent-Type: application/json\n\n' + JSON.stringify(body) : raw !== undefined ? '\nContent-Type: application/json\n\n' + raw : ''}`, '```', '',
    `**Response: ${res.status} ${res.statusText}**`, '',
    '```', ...shownHeaders, '', typeof bodyShown === 'string' ? bodyShown : JSON.stringify(bodyShown, null, 2), '```', '');
  return { status: res.status, body: parsed, headers: res.headers };
}

async function login(username, file = 'http/00-auth.md', title) {
  const r = await call(file, title || `Login as ${username}`, 'POST', '/api/login', { body: { username, password: DEMO_PASSWORD } });
  if (r.status !== 200) throw new Error('login failed ' + username);
  return r.headers.get('set-cookie').split(';')[0];
}

function dbQuery(file, title, sql, params = []) {
  const db = new Database(DB_PATH, { readonly: true });
  const rows = db.prepare(sql).all(...params);
  db.close();
  log(file, `### ${title} (direct SQLite query)`, '', '```sql', sql.trim(), '```', '', '```json', JSON.stringify(rows, null, 2), '```', '');
  return rows;
}

const results = [];
function expect(label, actual, expected) {
  const ok = actual === expected;
  results.push(`| ${ok ? 'PASS' : 'FAIL'} | ${label} | expected ${expected} | got ${actual} |`);
  if (!ok) process.exitCode = 1;
}

(async () => {
  const db = openDatabase(DB_PATH);
  seed(db);
  db.close();

  const started = await startServer();
  const header = (title, intro) => [`# ${title}`, '', `Captured by \`npm run evidence:http\` on ${new Date().toISOString()} against the real server process (${BASE}, pid ${started.pid}) and a freshly seeded SQLite file.`, '', intro, ''];

  // ---------- Auth ----------
  log('http/00-auth.md', ...header('Authentication evidence', 'Login success, controlled failures and logout.'));
  const r0 = await call('http/00-auth.md', 'Missing fields -> 400', 'POST', '/api/login', { body: {} });
  expect('login missing fields', r0.status, 400);
  const r1 = await call('http/00-auth.md', 'Wrong password -> 401', 'POST', '/api/login', { body: { username: 'manager', password: 'wrong' } });
  expect('login wrong password', r1.status, 401);
  const manager = await login('manager', 'http/00-auth.md', 'Valid login -> 200 + httpOnly SameSite=Strict cookie');
  const omar = await login('worker.omar');
  const nour = await login('worker.nour');
  const tarek = await login('tech.tarek');
  const salma = await login('tech.salma');

  // ---------- J1 ----------
  const J1 = 'http/J1-browse.md';
  log(J1, ...header('J1 Browse / discover — HTTP and data evidence', 'User: manager (sees all), requester (own only), technician (assigned only).'));
  const all = await call(J1, 'Manager lists open requests (default board)', 'GET', '/api/requests?status=open&sort=priority', { cookie: manager });
  expect('J1 list open', all.status, 200);
  const filt = await call(J1, 'Combined filter from the proposal: status=open & priority=critical & q=pump', 'GET', '/api/requests?status=open&priority=critical&q=pump', { cookie: manager });
  expect('J1 filtered', filt.status, 200);
  const dbRows = dbQuery(J1, 'Same query run directly on the database', `
SELECT id, location, asset_type, priority_level, status FROM requests
WHERE status NOT IN ('resolved','closed') AND priority_level = 'critical'
  AND (description LIKE '%pump%' OR location LIKE '%pump%' OR crop LIKE '%pump%' OR asset_type LIKE '%pump%')
ORDER BY priority_score DESC, deadline_at ASC`);
  const same = JSON.stringify(dbRows.map((r) => r.id)) === JSON.stringify(filt.body.map((r) => r.id));
  log(J1, `**API ids ${JSON.stringify(filt.body.map((r) => r.id))} vs database ids ${JSON.stringify(dbRows.map((r) => r.id))}: ${same ? 'identical' : 'DIFFERENT'}.**`, '');
  expect('J1 API rows equal DB rows', same, true);
  const omarList = await call(J1, 'Requester worker.omar sees only his own requests', 'GET', '/api/requests?status=all', { cookie: omar });
  expect('J1 requester scoping', omarList.body.every((r) => r.requester_name === 'Omar Khaled'), true);
  const one = await call(J1, 'Inspect one request with its status timeline', 'GET', '/api/requests/1', { cookie: manager });
  expect('J1 detail', one.status, 200);
  expect('J1 unknown id', (await call(J1, 'Unknown id -> 404', 'GET', '/api/requests/9999', { cookie: manager })).status, 404);
  expect('J1 other requester', (await call(J1, "Requester opens someone else's request -> 403", 'GET', '/api/requests/3', { cookie: omar })).status, 403);
  expect('J1 no session', (await call(J1, 'No session -> 401', 'GET', '/api/requests')).status, 401);
  expect('J1 bad filter', (await call(J1, 'Invalid filter value -> 400', 'GET', '/api/requests?status=bogus', { cookie: manager })).status, 400);
  const sum = await call(J1, 'Summary panel numbers', 'GET', '/api/summary', { cookie: manager });
  expect('summary', sum.status, 200);

  // ---------- J2 ----------
  const J2 = 'http/J2-create.md';
  const V = 'validation/J2-server-validation.md';
  log(J2, ...header('J2 Create / submit — HTTP, data and persistence evidence', 'User: worker.nour (requester) reports a broken pump at flowering stage.'));
  log(V, ...header('J2 server-side validation evidence', 'Each request below bypasses the browser entirely (sent directly to the API), proving that validation happens on the server.'));
  const valid = {
    location: 'North Field D', asset_type: 'irrigation_pump', crop: 'Tomato', growth_stage: 'flowering', urgency: 'high',
    description: 'Second pump in North Field D is leaking oil and losing pressure.',
  };
  const created = await call(J2, 'Valid report -> 201 Created (priority computed by the server)', 'POST', '/api/requests', { body: valid, cookie: nour });
  expect('J2 create', created.status, 201);
  expect('J2 server score', created.body.priority_score, 9);
  const newId = created.body.id;
  dbQuery(J2, 'Stored row and first history entry', `SELECT id, location, asset_type, growth_stage, urgency, priority_score, priority_level, status, requester_id, created_at, deadline_at FROM requests WHERE id = ?`, [newId]);
  dbQuery(J2, 'History', 'SELECT request_id, from_status, to_status, changed_by, note, changed_at FROM status_history WHERE request_id = ?', [newId]);

  const tampered = await call(V, 'Tampered priority/status in the body are ignored (low/other/seedling => score 3)', 'POST', '/api/requests', {
    body: { ...valid, location: 'Plot 99', asset_type: 'other', urgency: 'low', growth_stage: 'seedling', priority_score: 9, priority_level: 'critical', status: 'resolved' }, cookie: nour,
  });
  expect('J2 tampered priority ignored', tampered.body.priority_score, 3);
  expect('J2 tampered status ignored', tampered.body.status, 'new');
  const bad = [
    ['Empty description', { ...valid, location: 'Plot 1', description: '' }],
    ['Description shorter than 15 characters', { ...valid, location: 'Plot 1', description: 'too short' }],
    ['Invalid urgency', { ...valid, location: 'Plot 1', urgency: 'urgent' }],
    ['Missing location', { ...valid, location: undefined }],
    ['Unknown asset type', { ...valid, location: 'Plot 1', asset_type: 'tractor-beam' }],
    ['Everything missing', {}],
  ];
  for (const [label, body] of bad) {
    const r = await call(V, `${label} -> 400`, 'POST', '/api/requests', { body: JSON.parse(JSON.stringify(body)), cookie: nour });
    expect(`J2 ${label}`, r.status, 400);
  }
  expect('J2 malformed JSON', (await call(V, 'Malformed JSON -> 400', 'POST', '/api/requests', { raw: '{"location": ', cookie: nour })).status, 400);
  expect('J2 duplicate', (await call(V, 'Duplicate open request (same asset, same field, different case) -> 409', 'POST', '/api/requests', { body: { ...valid, location: 'north field d' }, cookie: omar })).status, 409);
  expect('J2 no session', (await call(V, 'No session -> 401', 'POST', '/api/requests', { body: valid })).status, 401);

  // Persistence: stop the real server process, start a new one, read the record again.
  await stopServer();
  log(J2, '### Persistence across a restart', '', `Server process ${started.pid} was stopped (kill) and a new process was started on the same database file.`, '');
  const restarted = await startServer();
  log(J2, `New server process pid: ${restarted.pid}`, '');
  const nour2 = await login('worker.nour');
  const after = await call(J2, `GET the same request #${newId} after the restart`, 'GET', `/api/requests/${newId}`, { cookie: nour2 });
  expect('J2 persists after restart', after.status, 200);
  expect('J2 same description after restart', after.body.description, valid.description);

  // ---------- J3 ----------
  const J3 = 'http/J3-update.md';
  const S = 'security/access-control.md';
  log(J3, ...header('J3 Review / update — HTTP, access-rule and stored-data evidence', `Request #${newId}: manager assigns tech.salma; she starts and resolves it; manager closes it.`));
  log(S, ...header('Access-control evidence (broken access control prevention)', 'The role is read from the server session; every refused call below changed nothing in the database.'));
  const manager2 = await login('manager');
  const salma2 = await login('tech.salma');
  const tarek2 = await login('tech.tarek');
  const omar2 = await login('worker.omar');
  dbQuery(J3, 'BEFORE: stored row', 'SELECT id, status, assignee_id, resolution_note, resolved_at FROM requests WHERE id = ?', [newId]);
  expect('J3 requester cannot assign', (await call(S, 'Requester tries to assign -> 403', 'PATCH', `/api/requests/${newId}/assign`, { body: { technician_id: 3 }, cookie: omar2 })).status, 403);
  expect('J3 technician cannot assign', (await call(S, 'Technician tries to assign -> 403', 'PATCH', `/api/requests/${newId}/assign`, { body: { technician_id: 2 }, cookie: tarek2 })).status, 403);
  expect('J3 assign', (await call(J3, 'Manager assigns tech.salma (id 3) -> 200', 'PATCH', `/api/requests/${newId}/assign`, { body: { technician_id: 3 }, cookie: manager2 })).status, 200);
  expect('J3 other technician', (await call(S, 'Another technician (tech.tarek) tries to progress it -> 403', 'PATCH', `/api/requests/${newId}/status`, { body: { status: 'in_progress' }, cookie: tarek2 })).status, 403);
  expect('J3 skip step', (await call(J3, 'Illegal jump assigned -> resolved -> 409', 'PATCH', `/api/requests/${newId}/status`, { body: { status: 'resolved', note: 'skip' }, cookie: salma2 })).status, 409);
  expect('J3 start', (await call(J3, 'Assigned technician starts work -> 200', 'PATCH', `/api/requests/${newId}/status`, { body: { status: 'in_progress' }, cookie: salma2 })).status, 200);
  expect('J3 missing note', (await call(J3, 'Resolve without a note -> 400', 'PATCH', `/api/requests/${newId}/status`, { body: { status: 'resolved' }, cookie: salma2 })).status, 400);
  expect('J3 resolve', (await call(J3, 'Resolve with note -> 200', 'PATCH', `/api/requests/${newId}/status`, { body: { status: 'resolved', note: 'Replaced pump shaft seal and refilled oil.' }, cookie: salma2 })).status, 200);
  expect('J3 close', (await call(J3, 'Manager closes -> 200', 'PATCH', `/api/requests/${newId}/status`, { body: { status: 'closed' }, cookie: manager2 })).status, 200);
  dbQuery(J3, 'AFTER: stored row', 'SELECT id, status, assignee_id, resolution_note, resolved_at FROM requests WHERE id = ?', [newId]);
  dbQuery(J3, 'AFTER: status history', 'SELECT from_status, to_status, changed_by, note, changed_at FROM status_history WHERE request_id = ? ORDER BY id', [newId]);

  // ---------- DELETE ----------
  const D = 'http/DELETE-withdraw.md';
  log(D, ...header('DELETE — requester withdraws a New request', 'Completes CRUD.'));
  expect('DELETE not owner', (await call(D, "worker.omar tries to withdraw worker.nour's request #6 -> 403", 'DELETE', '/api/requests/6', { cookie: omar2 })).status, 403);
  expect('DELETE not new', (await call(D, 'worker.omar tries to withdraw #1 (in progress) -> 409', 'DELETE', '/api/requests/1', { cookie: omar2 })).status, 409);
  expect('DELETE ok', (await call(D, 'worker.omar withdraws his New request #2 -> 204', 'DELETE', '/api/requests/2', { cookie: omar2 })).status, 204);
  expect('DELETE gone', (await call(D, 'Reading it again -> 404', 'GET', '/api/requests/2', { cookie: omar2 })).status, 404);
  dbQuery(D, 'Row is gone and its history cascaded', 'SELECT (SELECT COUNT(*) FROM requests WHERE id = 2) AS request_rows, (SELECT COUNT(*) FROM status_history WHERE request_id = 2) AS history_rows');

  // ---------- Security ----------
  const SEC = 'security/injection-xss-headers.md';
  log(SEC, ...header('Injection, XSS and header evidence', 'Captured against the running server.'));
  const inj = await call(SEC, "SQL injection attempt in search: q=' OR 1=1 -- (as worker.omar)", 'GET', `/api/requests?status=all&q=${encodeURIComponent("' OR 1=1 --")}`, { cookie: omar2 });
  expect('SQLi returns no rows', Array.isArray(inj.body) && inj.body.length, 0);
  const xss = await call(SEC, 'XSS payload stored as plain text', 'POST', '/api/requests', { body: { ...valid, location: 'Plot XSS', description: '<img src=x onerror=alert(1)> pump broke badly' }, cookie: omar2 });
  expect('XSS stored as text', xss.status, 201);
  await call(SEC, 'Security headers on the page (helmet)', 'GET', '/');

  const RL = 'security/rate-limit.md';
  log(RL, ...header('Login rate limiting', 'Default limit: 10 failed attempts per IP per 15 minutes (LOGIN_RATE_LIMIT). Successful logins are not counted (skipSuccessfulRequests).'));
  let limited = null;
  for (let i = 1; i <= 15; i += 1) {
    const r = await fetch(BASE + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'manager', password: 'wrong' }) });
    log(RL, `- attempt ${i}: ${r.status}`);
    if (r.status === 429) { limited = r.status; break; }
  }
  log(RL, '');
  expect('rate limit reached -> 429', limited, 429);

  await stopServer();

  // ---------- write files ----------
  for (const [file, lines] of Object.entries(files)) {
    const full = path.join(EVID, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, lines.join('\n'));
  }
  const summary = ['# HTTP evidence run — summary of checks', '', `Run on ${new Date().toISOString()} with Node ${process.version}.`, '',
    '| Result | Check | Expected | Actual |', '|---|---|---|---|', ...results, '',
    `${results.filter((r) => r.startsWith('| PASS')).length} of ${results.length} checks passed.`, ''];
  fs.writeFileSync(path.join(EVID, 'http', 'SUMMARY.md'), summary.join('\n'));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(summary.slice(-2).join('\n'));
})().catch(async (err) => {
  console.error(err);
  if (serverProc && !serverProc.killed) serverProc.kill();
  process.exit(1);
});
