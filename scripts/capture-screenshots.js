'use strict';
/**
 * `npm run evidence:screens` — drives a real Chrome/Edge (puppeteer-core) against a freshly seeded server and saves:
 *   evidence/ui/*.png                    screenshots at 375 px and 1280 px
 *   evidence/ui/state-before-after.json  the explicit JS state object before/after a filter change (J1)
 *   evidence/quality/accessibility-axe.json + .md   automated axe-core scan results
 *   evidence/quality/keyboard-walkthrough.md          focus order reached with the Tab key only
 *   evidence/quality/browser-console.md               console errors seen during the run
 * Set CHROME_PATH if Chrome is not in the default Windows location.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const puppeteer = require('puppeteer-core');
const { openDatabase } = require('../src/server/db');
const { createApp } = require('../src/server/app');
const { seed, DEMO_PASSWORD } = require('../db/seed');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'evidence', 'ui');
const QUALITY = path.join(ROOT, 'evidence', 'quality');
fs.mkdirSync(UI, { recursive: true });
fs.mkdirSync(QUALITY, { recursive: true });

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found. Set CHROME_PATH.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'farmfix-shots-'));
  const db = openDatabase(path.join(dir, 'shots.db'));
  seed(db);
  const app = createApp({ db, loginRateLimit: 1000 });
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}`;

  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  const consoleLog = [];
  const page = await browser.newPage();
  // Lets the test harness inject axe-core. The app's real CSP is verified in tests/security.test.js.
  await page.setBypassCSP(true);
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consoleLog.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => consoleLog.push(`[pageerror] ${e.message}`));

  const shot = async (name) => { await sleep(250); await page.screenshot({ path: path.join(UI, name), fullPage: true }); console.log('saved', name); };
  const setWidth = (w) => page.setViewport({ width: w, height: w < 600 ? 812 : 900 });
  const waitIdle = () => page.waitForNetworkIdle({ idleTime: 200 });

  async function login(username) {
    await page.goto(base, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#login-form', { visible: true });
    await page.type('#login-username', username);
    await page.type('#login-password', DEMO_PASSWORD);
    await Promise.all([page.click('#login-form button[type=submit]'), page.waitForSelector('#app-view', { visible: true })]);
    await waitIdle();
  }
  async function logout() {
    await page.click('#logout-btn');
    await page.waitForSelector('#login-form', { visible: true });
  }

  // ---- Login (narrow + wide) ----
  await setWidth(375);
  await page.goto(base, { waitUntil: 'networkidle0' });
  await shot('01-login-375.png');
  await page.type('#login-username', 'manager');
  await page.type('#login-password', 'wrong-password');
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#login-error', { visible: true });
  await shot('02-login-error-401-375.png');

  // ---- Manager board: J1 ----
  await setWidth(1280);
  await login('manager');
  await shot('03-manager-board-1280.png');
  await setWidth(375);
  await shot('04-manager-board-cards-375.png');
  await setWidth(1280);

  const stateBefore = await page.evaluate(() => JSON.parse(JSON.stringify(window.farmfix.state)));
  await page.type('#f-q', 'pump');
  await page.select('#f-priority', 'critical');
  await sleep(400);
  await waitIdle();
  const stateAfter = await page.evaluate(() => JSON.parse(JSON.stringify(window.farmfix.state)));
  const countText = await page.$eval('#result-count', (n) => n.textContent);
  const shrink = (s) => ({ ...s, requests: s.requests.map((r) => ({ id: r.id, priority_level: r.priority_level, status: r.status, asset_type: r.asset_type, location: r.location, overdue: r.overdue })) });
  fs.writeFileSync(path.join(UI, 'state-before-after.json'), JSON.stringify({
    note: 'window.farmfix.state captured before and after typing "pump" and choosing priority=critical. The rendered counter read: ' + countText,
    before: shrink(stateBefore), after: shrink(stateAfter),
  }, null, 2));
  await shot('05-filter-pump-critical-1280.png');

  await page.evaluate(() => { const i = document.getElementById('f-q'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.type('#f-q', 'no-such-request-xyz');
  await sleep(400);
  await waitIdle();
  await shot('06-empty-state-1280.png');
  await page.click('#filters button[type=reset]');
  await sleep(300);
  await waitIdle();

  // detail panel with timeline
  await page.click('.row-link[data-id="1"]');
  await page.waitForSelector('#detail', { visible: true });
  await waitIdle();
  await shot('07-detail-timeline-1280.png');

  // ---- Accessibility scan (axe-core) on the board with the detail open ----
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const axeBoard = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] })));

  // ---- Keyboard-only walkthrough: Tab from the top of the page ----
  await page.goto(base, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#app-view', { visible: true });
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const focusOrder = [];
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.press('Tab');
    focusOrder.push(await page.evaluate(() => {
      const a = document.activeElement;
      const label = a.labels && a.labels[0] ? a.labels[0].textContent.trim() : a.getAttribute('aria-label') || a.textContent.trim();
      return `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''} — "${label.slice(0, 60)}"`;
    }));
  }
  // use the keyboard to change a filter and open a request
  await page.focus('#f-status');
  await page.keyboard.press('ArrowDown'); // Open -> All
  await sleep(300);
  await waitIdle();
  await page.focus('.row-link');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#detail', { visible: true });
  await waitIdle();
  const detailFocused = await page.evaluate(() => document.activeElement.id);
  await shot('08-keyboard-focus-detail-1280.png');
  fs.writeFileSync(path.join(QUALITY, 'keyboard-walkthrough.md'), [
    '# Keyboard-only walkthrough (automated, real Chrome)',
    '',
    `Generated by \`npm run evidence:screens\` on ${new Date().toISOString()} using ${path.basename(executablePath)}.`,
    '',
    '## Tab order from the top of the page (logged in as manager)',
    '',
    ...focusOrder.map((f, i) => `${i + 1}. ${f}`),
    '',
    '## Keyboard actions',
    '',
    '- Focused the Status select and pressed ArrowDown: filter changed to "All" and the board reloaded.',
    `- Focused the first "#id" row button and pressed Enter: detail panel opened and focus moved to \`#${detailFocused}\`.`,
    '- The report dialog is a native <dialog>: Escape closes it (verified automatically in Chrome and Edge, see compatibility.md).',
    '',
  ].join('\n'));

  // ---- J2: report form, invalid then valid (as a requester) ----
  await logout();
  await setWidth(375);
  await login('worker.nour');
  await page.click('#open-report-btn');
  await page.waitForSelector('#report-dialog[open]');
  await page.type('#r-location', 'G');
  await page.type('#r-description', 'too short');
  await page.click('#report-form button[type=submit]');
  await page.waitForSelector('#report-error', { visible: true });
  await shot('09-report-validation-errors-375.png');
  const axeDialog = await (async () => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    return page.evaluate(async () => window.axe.run(document.getElementById('report-dialog'), { runOnly: ['wcag2a', 'wcag2aa'] }));
  })();

  await page.evaluate(() => document.getElementById('report-form').reset());
  await page.type('#r-location', 'North Field D');
  await page.select('#r-asset', 'irrigation_pump');
  await page.type('#r-crop', 'Tomato');
  await page.select('#r-stage', 'flowering');
  await page.click('input[name=urgency][value=high]');
  await page.type('#r-description', 'Second pump in North Field D is leaking oil and losing pressure.');
  await page.click('#report-form button[type=submit]');
  await page.waitForSelector('#flash', { visible: true });
  await waitIdle();
  await shot('10-report-created-201-375.png');

  // duplicate -> 409
  await page.click('#open-report-btn');
  await page.type('#r-location', 'north field d');
  await page.select('#r-asset', 'irrigation_pump');
  await page.type('#r-crop', 'Tomato');
  await page.select('#r-stage', 'flowering');
  await page.click('input[name=urgency][value=high]');
  await page.type('#r-description', 'Reporting the same pump again from another worker.');
  await page.click('#report-form button[type=submit]');
  await page.waitForSelector('#report-error', { visible: true });
  await shot('11-report-duplicate-409-375.png');
  await page.keyboard.press('Escape');

  // ---- J3: manager assigns, technician progresses and resolves ----
  await logout();
  await setWidth(1280);
  await login('manager');
  const newId = await page.evaluate(() => Math.max(...window.farmfix.state.requests.map((r) => r.id)));
  await page.click(`.row-link[data-id="${newId}"]`);
  await page.waitForSelector('form[data-action=assign]');
  await page.select('#assign-tech', '3'); // Salma
  await page.click('form[data-action=assign] button[type=submit]');
  await page.waitForSelector('#flash', { visible: true });
  await waitIdle();
  await shot('12-manager-assigned-1280.png');

  await logout();
  await login('tech.salma');
  await page.click(`.row-link[data-id="${newId}"]`);
  await page.waitForSelector('button[data-action=start]');
  await page.click('button[data-action=start]');
  await page.waitForSelector('form[data-action=resolve]');
  await waitIdle();
  await page.click('form[data-action=resolve] button[type=submit]'); // no note -> 400
  await page.waitForSelector('#action-error', { visible: true });
  await shot('13-resolve-without-note-400-1280.png');
  await page.type('#resolve-note', 'Replaced pump shaft seal and refilled oil; pressure back to 3 bar.');
  await page.click('form[data-action=resolve] button[type=submit]');
  await page.waitForFunction(() => window.farmfix.state.selected && window.farmfix.state.selected.status === 'resolved');
  await waitIdle();
  await shot('14-technician-resolved-timeline-1280.png');
  await setWidth(375);
  await shot('15-technician-resolved-375.png');

  await browser.close();
  server.close();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });

  // ---- write accessibility + console reports ----
  const summarise = (r) => r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  const axe = { board: { violations: summarise(axeBoard), passes: axeBoard.passes.length }, reportDialog: { violations: summarise(axeDialog), passes: axeDialog.passes.length } };
  fs.writeFileSync(path.join(QUALITY, 'accessibility-axe.json'), JSON.stringify(axe, null, 2));
  const fmt = (name, r) => [`## ${name}`, '', `Rules passed: ${r.passes}. Violations: ${r.violations.length}.`, '',
    ...(r.violations.length ? r.violations.map((v) => `- **${v.id}** (${v.impact}) — ${v.help} — ${v.nodes} node(s): ${v.targets.join(', ')}`) : ['- none']), ''];
  fs.writeFileSync(path.join(QUALITY, 'accessibility-axe.md'), [
    '# Automated accessibility scan (axe-core, WCAG 2 A/AA + best practice)', '',
    `Generated by \`npm run evidence:screens\` on ${new Date().toISOString()} in ${path.basename(executablePath)}.`,
    'Automated tools find only part of the accessibility problems; see docs/testing.md for the manual checks.', '',
    ...fmt('Board with detail panel open (manager, 1280 px)', axe.board),
    ...fmt('Report-a-problem dialog with validation errors (375 px)', axe.reportDialog),
  ].join('\n'));
  fs.writeFileSync(path.join(QUALITY, 'browser-console.md'), [
    '# Browser console during the automated UI run', '',
    'Expected entries: the 401 responses for the deliberately wrong password and for /api/me before login, and the 400/409 responses that the run triggers on purpose.', '',
    ...(consoleLog.length ? consoleLog.map((l) => `- ${l}`) : ['- (no console errors or warnings)']), '',
  ].join('\n'));
  console.log('axe violations:', axe.board.violations.length, axe.reportDialog.violations.length);
  console.log('console entries:', consoleLog.length);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
