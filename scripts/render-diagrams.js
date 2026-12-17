'use strict';
/** Renders the report/slide diagrams (HTML+CSS -> PNG with Chrome). Output: docs/diagrams/*.png */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const OUT = path.join(__dirname, '..', 'docs', 'diagrams');
fs.mkdirSync(OUT, { recursive: true });
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p));

const CSS = `
  body{margin:0;font-family:"Segoe UI",Arial,sans-serif;color:#1d2a1f;background:#fff}
  .wrap{padding:28px}
  h1{font-size:22px;margin:0 0 18px;color:#1F4E79}
  .row{display:flex;gap:26px;align-items:stretch}
  .tier{flex:1;border:2px solid #2f6b3a;border-radius:14px;padding:14px 16px;background:#f3f8f1}
  .tier h2{margin:0 0 8px;font-size:18px;color:#234f2b}
  .tier.db{border-color:#1F4E79;background:#eef4fb}.tier.db h2{color:#1F4E79}
  .box{background:#fff;border:1px solid #9fb8a3;border-radius:8px;padding:7px 10px;margin:6px 0;font-size:14px}
  .box b{display:block;font-size:14px}
  .box span{color:#56645a;font-size:12.5px}
  .arrow{display:flex;flex-direction:column;justify-content:center;align-items:center;font-size:13px;color:#56645a;min-width:120px;text-align:center}
  .arrow .line{font-size:30px;color:#2f6b3a;line-height:1}
  .steps{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
  .step{border:2px solid #2f6b3a;border-radius:10px;padding:10px 12px;background:#f3f8f1;font-size:14px;max-width:170px;text-align:center}
  .step small{display:block;color:#56645a;font-size:12px;margin-top:3px}
  .to{font-size:24px;color:#2f6b3a}
  .state{border-radius:30px;padding:12px 18px;font-weight:700;font-size:16px;border:2px solid #2f6b3a;background:#f3f8f1;text-align:center}
  .grid{display:grid;grid-template-columns:repeat(9,auto);align-items:center;gap:8px;justify-content:start}
  .lbl{font-size:12.5px;color:#56645a;text-align:center}
  .err{margin-top:14px;font-size:13.5px;color:#56645a}
  .err b{color:#b3261e}
  table{border-collapse:collapse;font-size:15px}
  td,th{border:1px solid #c9d3c6;padding:6px 12px;text-align:center}
  th{background:#eef2ea}
  .crit{background:#fde8e6;color:#b3261e;font-weight:700}.high{background:#fff0dc;color:#9a4a00;font-weight:700}
  .norm{background:#e3f0fb;color:#1d5b8f;font-weight:700}.low{background:#eceee9;font-weight:700}
`;

const DIAGRAMS = {
  architecture: { width: 1180, html: `
    <h1>FarmFix Hub — system architecture</h1>
    <div class="row">
      <div class="tier"><h2>Browser (front end)</h2>
        <div class="box"><b>index.html + styles.css</b><span>semantic HTML5, responsive (cards &lt;760px, table ≥760px)</span></div>
        <div class="box"><b>main.js</b><span>event handlers → API → setState</span></div>
        <div class="box"><b>state.js</b><span>explicit state object + derived data</span></div>
        <div class="box"><b>render.js</b><span>state → DOM (textContent only)</span></div>
        <div class="box"><b>api.js</b><span>fetch, JSON, ApiError(status)</span></div>
      </div>
      <div class="arrow"><div class="line">⇄</div>HTTP + JSON<br>session cookie<br>(HttpOnly, SameSite)</div>
      <div class="tier"><h2>Node.js + Express (API)</h2>
        <div class="box"><b>app.js</b><span>helmet · JSON 10kb · error handler</span></div>
        <div class="box"><b>auth.js + routes/auth.js</b><span>bcrypt · sessions · roles · rate limit</span></div>
        <div class="box"><b>routes/requests.js</b><span>J1 · J2 · J3 · DELETE · summary · workflow</span></div>
        <div class="box"><b>validation.js · priority.js</b><span>server-side rules · Crop-Risk score</span></div>
        <div class="box"><b>repository.js</b><span>parameterized SQL · visibility · transactions</span></div>
      </div>
      <div class="arrow"><div class="line">⇄</div>SQL with<br>bound parameters</div>
      <div class="tier db"><h2>SQLite file</h2>
        <div class="box"><b>users</b><span>role, bcrypt hash</span></div>
        <div class="box"><b>requests</b><span>priority, status, deadline</span></div>
        <div class="box"><b>status_history</b><span>timeline (cascade)</span></div>
        <div class="box"><b>sessions</b><span>SHA-256 token hash</span></div>
        <div class="box"><b>data/farmfix.db</b><span>survives restart</span></div>
      </div>
    </div>` },
  journey: { width: 1180, html: `
    <h1>One complete journey (J2: report a problem)</h1>
    <div class="steps">
      <div class="step"><b>1. Browser action</b><small>worker submits the labelled form</small></div><div class="to">→</div>
      <div class="step"><b>2. HTTP request</b><small>POST /api/requests (JSON + cookie)</small></div><div class="to">→</div>
      <div class="step"><b>3. Server checks</b><small>session (401) · validation (400) · duplicate (409)</small></div><div class="to">→</div>
      <div class="step"><b>4. Business logic</b><small>score = urgency + asset + stage → level, deadline</small></div><div class="to">→</div>
      <div class="step"><b>5. Stored data</b><small>INSERT request + history (one transaction)</small></div><div class="to">→</div>
      <div class="step"><b>6. Response</b><small>201 Created + Location + record</small></div><div class="to">→</div>
      <div class="step"><b>7. Updated UI</b><small>setState → render: message, board, counters</small></div>
    </div>` },
  workflow: { width: 1180, html: `
    <h1>J3 status workflow (forward only)</h1>
    <div class="grid">
      <div class="state">New</div><div class="lbl">manager<br>assigns →</div>
      <div class="state">Assigned</div><div class="lbl">assigned tech<br>starts →</div>
      <div class="state">In progress</div><div class="lbl">assigned tech<br>resolves + note →</div>
      <div class="state">Resolved</div><div class="lbl">manager<br>closes →</div>
      <div class="state">Closed</div>
    </div>
    <div class="err">Manager can <b style="color:#2f6b3a">reopen</b> Resolved/Closed → Assigned · Requester can <b style="color:#2f6b3a">withdraw</b> (DELETE) only while New.<br>
    Wrong role or not the assigned technician → <b>403</b> · skipping/backward step → <b>409</b> · resolution note missing → <b>400</b> · unknown id → <b>404</b></div>` },
  priority: { width: 900, html: `
    <h1>Crop-Risk Priority Score = urgency + asset + growth stage</h1>
    <div class="row" style="gap:18px">
      <table><tr><th>Urgency</th><th>pts</th></tr><tr><td>low</td><td>1</td></tr><tr><td>medium</td><td>2</td></tr><tr><td>high</td><td>3</td></tr></table>
      <table><tr><th>Asset</th><th>pts</th></tr><tr><td>irrigation pump</td><td>3</td></tr><tr><td>sensors, gateway, machinery</td><td>2</td></tr><tr><td>valve, other</td><td>1</td></tr></table>
      <table><tr><th>Growth stage</th><th>pts</th></tr><tr><td>seedling, vegetative</td><td>1</td></tr><tr><td>flowering, harvest</td><td>3</td></tr></table>
      <table><tr><th>Score</th><th>Level</th><th>Fix within</th></tr><tr class="crit"><td>8–9</td><td>Critical</td><td>4 h</td></tr><tr class="high"><td>6–7</td><td>High</td><td>24 h</td></tr><tr class="norm"><td>4–5</td><td>Normal</td><td>72 h</td></tr><tr class="low"><td>3</td><td>Low</td><td>7 days</td></tr></table>
    </div>` },
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage();
  for (const [name, d] of Object.entries(DIAGRAMS)) {
    await page.setViewport({ width: d.width, height: 400, deviceScaleFactor: 2 });
    await page.setContent(`<!doctype html><html><head><style>${CSS}</style></head><body><div class="wrap">${d.html}</div></body></html>`);
    const el = await page.$('.wrap');
    await el.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log('saved', name);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
