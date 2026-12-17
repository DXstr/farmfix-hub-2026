# Injection, XSS and header evidence

Captured by `npm run evidence:http` on 2026-12-17T23:48:47.548Z against the real server process (http://localhost:3456, pid 27652) and a freshly seeded SQLite file.

Captured against the running server.

### SQL injection attempt in search: q=' OR 1=1 -- (as worker.omar)

```http
GET /api/requests?status=all&q='%20OR%201%3D1%20--
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
x-total-count: 5
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

[]
```

### XSS payload stored as plain text

```http
POST /api/requests
Content-Type: application/json

{"location":"Plot XSS","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"<img src=x onerror=alert(1)> pump broke badly"}
```

**Response: 201 Created**

```
content-type: application/json; charset=utf-8
location: /api/requests/15
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 15,
  "location": "Plot XSS",
  "asset_type": "irrigation_pump",
  "crop": "Tomato",
  "growth_stage": "flowering",
  "urgency": "high",
  "description": "<img src=x onerror=alert(1)> pump broke badly",
  "priority_score": 9,
  "priority_level": "critical",
  "status": "new",
  "requester_id": 4,
  "assignee_id": null,
  "resolution_note": null,
  "created_at": "2026-12-17T23:48:47.554Z",
  "updated_at": "2026-12-17T23:48:47.554Z",
  "deadline_at": "2026-12-18T03:48:47.554Z",
  "resolved_at": null,
  "requester_name": "Omar Khaled",
  "assignee_name": null,
  "overdue": false,
  "deadline_hours": 4
}
```

### Security headers on the page (helmet)

```http
GET /
```

**Response: 200 OK**

```
content-type: text/html; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>FarmFix Hub — Smart-Farm Service Desk</title>
  <meta name="description" content="Report, prioritise by crop risk, assign and track smart-farm maintenance requests.">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/css/styles.css">
  <script type="module" src="/js/main.js"></script>
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <header class="site-header">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">FF</span>
      <div>
        <p class="brand-name">FarmFix Hub</p>
        <p class="brand-tag">Maintenance ranked by crop risk</p>
      </div>
    </div>
    <div class="user-bar" id="user-bar" hidden>
      <span id="user-label"></span>
      <button type="button" class="btn btn-ghost" id="logout-btn">Log out</button>
    </div>
  </header>

  <main id="main" tabindex="-1">
    <!-- Global status / error messages (announced to screen readers) -->
    <div id="flash" class="flash" role="status" aria-live="polite" hidden></div>

    <!-- ===== Login ===== -->
    <section id="login-view" class="card login-card" aria-labelledby="login-title" hidden>
      <h1 id="login-title">Sign in</h1>
      <p class="muted">Use one of the seeded demo accounts listed in the README.</p>
      <form id="login-form" novalidate>
        <div class="field">
          <label for="login-username">Username</label>
          <input id="login-username" name="username" autocomplete="username" required>
        </div>
        <div class="field">
          <label for="login-password">Password</label>
          <input id="login-password" name="password" type="password" autocomplete="current-password" required>
        </div>
        <p id="login-error" class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary">Sign in</button>
      </form>
    </section>

    <!-- ===== Application ===== -->
    <div id="app-view" hidden>
      <div class="page-head">
        <h1>Request board</h1>
        <button type="button" class="btn btn-primary" id="open-report-btn" aria-controls="report-dialog">+ Report a problem</button>
      </div>

      <!-- Summary panel: derived from stored data via GET /api/summary -->
      <section aria-labelledby="summary-title" class="summary">
        <h2 id="summary-title" class="visually-hidden">Summary</h2>
        <dl class="summary-grid" id="summary">
          <div class="stat"><dt>Open</dt><dd id="stat-open">–</dd></div>
          <div class="stat stat-critical"><dt>Critical</dt><dd id="stat-critical">–</dd></div>
          <div class="stat stat-overdue"><dt>Overdue</dt><dd id="stat-overdue">–</dd></div>
          <div class="stat"><dt>Total visible</dt><dd id="stat-total">–</dd></div>
        </dl>
      </section>

      <!-- J1 filters -->
      <section aria-labelledby="filters-title" class="card filters-card">
        <h2 id="filters-title" class="visually-hidden">Search and filter</h2>
        <form id="filters" class="filters" role="search">
          <div class="field field-grow">
            <label for="f-q">Search</label>
            <input id="f-q" name="q" type="search" placeholder="e.g. pump, Greenhouse 2, #4" maxlength="100">
          </div>
          <div class="field">
            <label for="f-status">Status</label>
            <select id="f-status" name="status">
              <option value="open">Open (not resolved)</option>
              <option value="all">All</option>
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div class="field">
            <label for="f-priority">Priority</label>
            <select id="f-priority" name="priority">
              <option value="all">All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div class="field">
            <label for="f-asset">Asset type</label>
            <select id="f-asset" name="asset_type">
              <option value="all">All</option>
              <option value="irrigation_pump">Irrigation pump</option>
              <option value="valve">Valve</option>
              <option value="soil_sensor">Soil sensor</option>
              <option value="weather_sensor">Weather sensor</option>
              <option value="gateway">Gateway</option>
              <option value="machinery">Machinery</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div class="field">
            <label for="f-sort">Sort by</label>
            <select id="f-sort" name="sort">
              <option value="priority">Priority (highest first)</option>
              <option value="deadline">Deadline (soonest first)</option>
              <option value="newest">Newest first</option>
            </select>
          </div>
          <button type="reset" class="btn btn-ghost">Clear</button>
        </form>
      </section>

      <div class="board-layout">
        <!-- J1 results -->
        <section aria-labelledby="results-title" class="board">
          <h2 id="results-title" class="visually-hidden">Requests</h2>
          <p id="result-count" class="result-count" aria-live="polite"></p>
          <div id="board-loading" class="muted" hidden>Loading requests…</div>
          <div id="board-error" class="form-error" role="alert" hidden></div>
          <div id="board-empty" class="empty" hidden>
            <p><strong>No requests match these filters.</strong></p>
            <p class="muted">Try clearing the search or choosing “All” statuses.</p>
          </div>
          <table id="board-table" class="board-table">
            <caption class="visually-hidden">Maintenance requests. Select a request to see its details.</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Priority</th>
                <th scope="col">Asset / location</th>
                <th scope="col">Crop</th>
                <th scope="col">Status</th>
                <th scope="col">Assignee</th>
                <th scope="col">Deadline</th>
              </tr>
            </thead>
            <tbody id="board-body"></tbody>
          </table>
        </section>

        <!-- J1 detail + J3 actions -->
        <section id="detail" class="card detail" aria-labelledby="detail-title" tabindex="-1" hidden>
          <div class="detail-head">
            <h2 id="detail-title"></h2>
            <button type="button" class="btn btn-ghost" id="close-detail-btn" aria-label="Close details">✕</button>
          </div>
          <div id="detail-badges" class="badges"></div>
          <dl id="detail-fields" class="detail-fields"></dl>
          <div id="detail-actions" class="detail-actions"></div>
          <p id="action-error" class="form-error" role="alert" hidden></p>
          <h3>Status timeline</h3>
          <ol id="detail-timeline" class="timeline"></ol>
        </section>
      </div>
    </div>
  </main>

  <!-- ===== J2: Report a problem ===== -->
  <dialog id="report-dialog" aria-labelledby="report-title">
    <form id="report-form" novalidate>
      <h2 id="report-title">Report a problem</h2>
      <p class="muted">The priority and repair deadline are calculated by the server from urgency, asset and crop stage.</p>
      <div class="form-grid">
        <div class="field">
          <label for="r-location">Field / location <span aria-hidden="true">*</span></label>
          <input id="r-location" name="location" required minlength="2" maxlength="60" aria-describedby="r-location-err">
          <p class="field-error" id="r-location-err"></p>
        </div>
        <div class="field">
          <label for="r-asset">Asset type <span aria-hidden="true">*</span></label>
          <select id="r-asset" name="asset_type" required aria-describedby="r-asset_type-err">
            <option value="">Choose…</option>
            <option value="irrigation_pump">Irrigation pump</option>
            <option value="valve">Valve</option>
            <option value="soil_sensor">Soil sensor</option>
            <option value="weather_sensor">Weather sensor</option>
            <option value="gateway">Gateway</option>
            <option value="machinery">Machinery</option>
            <option value="other">Other</option>
          </select>
          <p class="field-error" id="r-asset_type-err"></p>
        </div>
        <div class="field">
          <label for="r-crop">Crop <span aria-hidden="true">*</span></label>
          <input id="r-crop" name="crop" required minlength="2" maxlength="40" aria-describedby="r-crop-err">
          <p class="field-error" id="r-crop-err"></p>
        </div>
        <div class="field">
          <label for="r-stage">Growth stage <span aria-hidden="true">*</span></label>
          <select id="r-stage" name="growth_stage" required aria-describedby="r-growth_stage-err">
            <option value="">Choose…</option>
            <option value="seedling">Seedling</option>
            <option value="vegetative">Vegetative</option>
            <option value="flowering">Flowering</option>
            <option value="harvest">Harvest</option>
          </select>
          <p class="field-error" id="r-growth_stage-err"></p>
        </div>
      </div>
      <fieldset class="field" aria-describedby="r-urgency-err">
        <legend>Urgency <span aria-hidden="true">*</span></legend>
        <div class="radio-row">
          <label><input type="radio" name="urgency" value="low" required> Low</label>
          <label><input type="radio" name="urgency" value="medium"> Medium</label>
          <label><input type="radio" name="urgency" value="high"> High</label>
        </div>
        <p class="field-error" id="r-urgency-err"></p>
      </fieldset>
      <div class="field">
        <label for="r-description">Description (15–500 characters) <span aria-hidden="true">*</span></label>
        <textarea id="r-description" name="description" rows="4" required minlength="15" maxlength="500" aria-describedby="r-description-err r-description-count"></textarea>
        <p class="hint" id="r-description-count">0 / 500</p>
        <p class="field-error" id="r-description-err"></p>
      </div>
      <p id="report-error" class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" id="cancel-report-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Submit request</button>
      </div>
    </form>
  </dialog>

  <footer class="site-footer">
    <p>FarmFix Hub · CSE362c / CSE5531 Web Design Concepts · Fall 2026</p>
  </footer>
</body>
</html>

```
