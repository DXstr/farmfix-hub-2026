# System design and architecture

## 1. Overview

FarmFix Hub is a classic three-tier web application that runs locally:

```
┌────────────────────────────┐   HTTP + JSON    ┌──────────────────────────────┐   SQL (bound params)  ┌──────────────────┐
│  Browser (front end)       │ ───────────────▶ │  Node.js + Express (API)     │ ────────────────────▶ │  SQLite file     │
│  index.html + CSS          │                  │  auth · validation · rules   │                       │  data/farmfix.db │
│  ES modules:               │ ◀─────────────── │  routes · repository         │ ◀──────────────────── │  users, requests │
│  api · state · render·main │   status + JSON  │  helmet · rate limit         │      rows             │  history,sessions│
└────────────────────────────┘                  └──────────────────────────────┘                       └──────────────────┘
```

- **Front end:** semantic HTML5, responsive CSS (Grid/Flexbox, media queries), vanilla JavaScript ES modules. No framework.
- **Server/API:** Node.js with Express 5. JSON REST routes, correct HTTP methods and status codes, a controlled error handler.
- **Data:** SQLite through `better-sqlite3`. The data is a file on disk, so it survives a restart.

```mermaid
flowchart LR
  subgraph Browser
    M[main.js<br/>event handlers] --> A[api.js<br/>fetch]
    M --> S[state.js<br/>state object]
    S --> R[render.js<br/>DOM via textContent]
  end
  A -- JSON over HTTP --> AP[app.js<br/>helmet, json, routes]
  subgraph Server
    AP --> AU[auth.js<br/>session + roles]
    AP --> RT[routes/requests.js<br/>workflow]
    RT --> V[validation.js]
    RT --> P[priority.js<br/>Crop-Risk score]
    RT --> RP[repository.js<br/>parameterized SQL]
  end
  RP --> DB[(SQLite file)]
```

## 2. One complete cross-layer journey (J2 as the worked example)

```mermaid
sequenceDiagram
  participant U as Farm worker
  participant B as Browser (main.js)
  participant S as Express (routes/requests.js)
  participant D as SQLite
  U->>B: fills "Report a problem" and presses Submit
  B->>S: POST /api/requests {location, asset_type, crop, growth_stage, urgency, description}
  S->>S: requireAuth: session cookie -> user (401 if missing)
  S->>S: validateNewRequest: trim, lengths, allowed values (400 + details)
  S->>D: SELECT open duplicate (same asset + field)  (409 if found)
  S->>S: computePriority(urgency, asset, stage) -> score, level, deadline
  S->>D: BEGIN; INSERT requests; INSERT status_history; COMMIT
  S-->>B: 201 Created + Location + saved record
  B->>B: setState(...) then render(): flash, board, counters
  B->>S: GET /api/requests + GET /api/summary (refresh)
```

The same flow applies to every journey: **browser action → HTTP request → server validation and logic → stored data → response → updated interface.**

## 3. Front-end design: event → state → derived data → render

| Module | Responsibility | Key functions |
|---|---|---|
| `js/api.js` | The only module that talks to the server. Turns HTTP errors into `ApiError(status, message, details)`. | `api.listRequests`, `api.createRequest`, `api.assign`, `api.changeStatus`, `buildQuery` |
| `js/state.js` | One explicit `state` object: `user, filters, requests, totalVisible, summary, selectedId, selected, technicians, loading, error, flash`. Subscribers are notified on every `setState`. | `setState`, `setFilters`, `subscribe`, derived: `resultCountLabel`, `availableActions` |
| `js/render.js` | Pure state → DOM. Builds elements with `createElement` + `textContent` (never `innerHTML`). | `renderAll`, `renderBoard`, `renderDetail`, `renderSummary`, `showFieldErrors` |
| `js/main.js` | Wires DOM events to API calls and state changes. Debounces search (250 ms) and ignores stale responses (`listSeq`). | filter `input` handler, `runAction`, report form `submit` |

Example (J1 filter change): `input` event on `#f-priority` → `setFilters({priority:'critical'})` → `loadRequests()` →
`api.listRequests(state.filters)` → `setState({requests, totalVisible})` → subscribed `renderAll` redraws the board and the
counter `resultCountLabel(state)` (“1 of 12 requests”). Real captured state: `evidence/ui/state-before-after.json`.

**Responsive layout:** mobile-first CSS. Below 760 px each table row is displayed as a card (CSS Grid with `data-label`
captions); from 760 px it is a normal table; from 1100 px the detail panel sits beside the board (sticky).

**Accessibility:** skip link, landmarks (`header`, `main`, `section` with headings), every input has a `<label>`,
radio group in a `<fieldset>`/`<legend>`, errors linked with `aria-describedby` and marked `aria-invalid`, live regions
for the counter and messages (`aria-live`, `role="alert"`), native `<dialog>` (focus trapping, Esc to close), visible
`:focus-visible` outline, 44 px minimum touch targets, `prefers-reduced-motion` respected.

## 4. Server design

| File | Responsibility |
|---|---|
| `server.js` | Entry point: opens the DB file, starts listening, closes cleanly on Ctrl+C. |
| `app.js` | `createApp({db, now, ...})`: helmet, `express.json({limit:'10kb'})`, routes, JSON 404 for unknown `/api`, static files, error handler (400 malformed JSON, 413 too large, 500 without a stack trace). Kept separate from `server.js` so tests can build an app on a temporary database. `now` is injectable so tests can move the clock. |
| `auth.js` | bcrypt verification, session cookie, `requireAuth`, `requireRole(...)`. |
| `routes/auth.js` | `/api/login` (rate limited), `/api/logout`, `/api/me`, `/api/technicians`. |
| `routes/requests.js` | J1 list/detail, J2 create, J3 assign/status, DELETE, summary. Holds the **status workflow tables**. |
| `validation.js` | Allowed values and length rules; whitelists fields so extra fields are ignored. |
| `priority.js` | The business rule: score, level, deadline, `isOverdue`. |
| `repository.js` | All SQL. Prepared statements with bound parameters. Role-based visibility clause. Transactions for "row + history" writes. |

### Status workflow (J3)

```mermaid
stateDiagram-v2
  [*] --> new: requester reports (POST)
  new --> assigned: manager assigns
  assigned --> assigned: manager reassigns
  assigned --> in_progress: assigned technician
  in_progress --> resolved: assigned technician + note
  resolved --> closed: manager
  resolved --> assigned: manager reopens
  closed --> assigned: manager reopens
  new --> [*]: requester withdraws (DELETE)
```

The checks run in this order, and each one has its own status code:
1. The status value is unknown → **400**.
2. The request doesn't exist → **404**, or the user can't see it → **403**.
3. The role or person may not make this kind of change → **403**.
4. The transition isn't allowed from the current status → **409**.
5. The resolution note is missing or too long → **400**.

### Role-based visibility

| Role | Sees | Can do |
|---|---|---|
| requester | requests they reported | create, withdraw own `new` request |
| technician | requests assigned to them | create; `assigned→in_progress→resolved` on own assignments |
| manager | all requests | create; assign/reassign (`new`/`assigned`), close (`resolved`), reopen (`resolved`/`closed`) |

The role always comes from the **server-side session** (`sessions` table joined to `users`), never from the request body.

## 5. Key design decisions

| Decision | Why | Alternative considered |
|---|---|---|
| Vanilla JS modules, no framework | Course focus is on understanding events/state/rendering; small app; no build step. | React — adds tooling without changing the required functionality. |
| SQLite file via `better-sqlite3` | Zero-install database, real SQL, persists across restarts, synchronous API keeps the code simple. | MySQL/PostgreSQL — needs a server; JSON file — no constraints/transactions. |
| Sessions stored in SQLite (token hash) | Survive a restart, can be revoked on logout, no extra dependency. | `express-session` MemoryStore (lost on restart) or JWT (hard to revoke). |
| Priority computed only on the server | The browser can be tampered with; business rules must be enforced by the server. | Computing in the browser — insecure. |
| Overdue derived at read time, not stored | Always correct for "now"; no background job needed. | Storing a flag — goes stale. |
| ISO-8601 UTC timestamps with `Z` | Same instant in every time zone (see the diagnosis case). | SQLite `datetime()` strings — zone-less, parsed as local time by JS. |
| Table→cards with CSS only | One DOM, accessible table semantics on wide screens, readable cards on phones. | Two separate renderings. |
| `bcryptjs` (pure JS) | Same bcrypt algorithm and hash format as `bcrypt`, without native compilation. | `bcrypt` native module — compile problems on some Windows machines. |
