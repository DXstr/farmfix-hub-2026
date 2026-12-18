# FarmFix Hub — Smart Farm Service Desk

**CSE362c / CSE5531 Web Design Concepts · Fall 2026 · MSA University**
Team: Haneen Sherif Shawky (233813) · Ayman Mostafa Negm (237701)

FarmFix Hub is a small ServiceHub web application for **maintenance requests on smart farm equipment**
(irrigation pumps, valves, soil/weather sensors, gateways, machinery). Farm workers report faults,
the server ranks every request with a **Crop Risk Priority Score**, the manager assigns a technician,
and the technician moves it through a controlled workflow until it is resolved and closed.

> **What makes it different:** a normal help desk ranks requests by whoever complains loudest. FarmFix Hub
> computes the priority **on the server** from urgency, how critical the asset is and the crop's growth stage.
> A pump failure at flowering outranks the same failure at seedling. The score also sets a repair deadline
> and an automatic **Overdue** flag.

   

## 1. Prerequisites

| Tool | Version | Check |
|   |   |   |
| Node.js | **22 or newer** (required by better sqlite3 and helmet; tested on 26.12.1) | `node  v` |
| npm | comes with Node (tested on 11.20.0) | `npm  v` |
| A modern browser | Chrome / Edge / Firefox | — |

No database server is needed: data is kept in a **SQLite file** (`data/farmfix.db`) through `better sqlite3`,
which ships prebuilt binaries for Windows, macOS and Linux.

## 2. Setup and run (tested)

```bash
npm install          # install dependencies
npm run db:reset     # create data/farmfix.db from db/schema.sql and load the seed data
npm start            # http://localhost:3000
```

Open **http://localhost:3000** and sign in with a demo account:

| Username | Role | What they can do |
|   |   |   |
| `manager` | Manager | sees every request, assigns technicians, closes / reopens |
| `tech.tarek` | Technician | sees requests assigned to him, starts and resolves them |
| `tech.salma` | Technician | same, for her own assignments |
| `worker.omar` | Requester (farm worker) | reports problems, sees and withdraws his own requests |
| `worker.nour` | Requester (farm worker) | same |

Password for every demo account: **`FarmFix2026!`** (seed/demo data only; it is not a real secret).

Optional settings are listed in [`.env.example`](.env.example) (`PORT`, `DB_PATH`, `SESSION_TTL_HOURS`,
`COOKIE_SECURE`, `LOGIN_RATE_LIMIT`, `LOGIN_RATE_WINDOW_MIN`). Example: `PORT=4000 npm start`
(PowerShell: `$env:PORT=4000; npm start`).

**If setup fails**
  `npm install` tries to compile `better sqlite3`: the project's `.npmrc` (`ignore scripts=true`) prevents this, because the package ships
  prebuilt binaries for Windows, macOS and Linux. Keep `.npmrc` next to `package.json`.
  "Unsupported engine" or syntax errors: install Node.js 22 LTS or newer.
  Port 3000 busy: `PORT=4000 npm start` (PowerShell: `$env:PORT=4000; npm start`).
  "Too many login attempts": restart the server (the limiter is in memory).

**Data survives a restart:** stop the server (Ctrl+C) and run `npm start` again; everything you created is
still there. `npm run db:reset` returns to the seed data.

## 3. The three user journeys

### J1 — Browse / discover
A signed in user opens the **Request board**, types a keyword (e.g. `pump`), filters by status, priority or
asset type, sorts by priority, deadline or newest, and clicks a request to see its details and **status timeline**.
The board updates without reloading the page and shows a live counter (“3 of 12 requests”), coloured priority badges,
an **Overdue** flag and a friendly empty state. Requesters see only their own requests, technicians only their
assigned work, and managers see everything.
`GET /api/requests?status=open&priority=critical&q=pump` · `GET /api/requests/:id`

### J2 — Create / submit
A user clicks **Report a problem**, fills in the labelled form (field/location, asset type, crop, growth stage,
urgency, description) and submits. The **server** validates everything (required fields, allowed values,
description 15–500 characters after trimming, location 2–60, crop 2–40, no duplicate open request for the same
asset in the same field), **ignores any priority sent by the browser**, computes the score and deadline, and
saves the request with its first history entry. Reply: `201 Created`, then the page shows
“Request #13 received — Priority: Critical (score 9), fix within 4 hours.” Invalid input shows messages next to each field.
`POST /api/requests`

### J3 — Review / update
The **manager** assigns a technician. Only the **assigned technician** can move the request
`assigned → in_progress → resolved` (a resolution note is required). The manager can then **close** it or **reopen** it.
Skipping a step returns `409`, a role that isn't allowed gets `403`, and a missing note gets `400`. The badge, timeline,
counters and Overdue flag update immediately.
`PATCH /api/requests/:id/assign` · `PATCH /api/requests/:id/status`

A requester can also **withdraw** (delete) their own request while it is still `new`: `DELETE /api/requests/:id`,
which completes CRUD.

## 4. Crop Risk Priority Score (business rule)

`score = urgency + asset criticality + growth stage` (range 3–9)

| Urgency | pts | Asset | pts | Growth stage | pts |
|   |   |   |   |   |   |
| low | 1 | irrigation pump | 3 | seedling | 1 |
| medium | 2 | soil sensor, weather sensor, gateway, machinery | 2 | vegetative | 1 |
| high | 3 | valve, other | 1 | flowering | 3 |
| | | | | harvest | 3 |

| Score | Level | Repair deadline |
|   |   |   |
| 8–9 | Critical | 4 hours |
| 6–7 | High | 24 hours |
| 4–5 | Normal | 72 hours |
| 3 | Low | 7 days |

Implemented in [`src/server/priority.js`](src/server/priority.js) and tested exhaustively (all 84 combinations) in
[`tests/priority.test.js`](tests/priority.test.js).

## 5. API contract

| Method & route | Purpose | Success | Controlled errors |
|   |   |   |   |
| `POST /api/login` | start a session | 200 | 400, 401, 429 |
| `POST /api/logout` | end the session | 204 | 401 |
| `GET /api/me` | current user (restores the session after a reload) | 200 | 401 |
| `GET /api/technicians` | technician list for the assign menu (manager) | 200 | 401, 403 |
| `GET /api/requests` | search / filter / sort (J1) | 200 | 400, 401 |
| `GET /api/requests/:id` | one request + history (J1) | 200 | 401, 403, 404 |
| `POST /api/requests` | create (J2) | 201 | 400, 401, 409 |
| `PATCH /api/requests/:id/assign` | manager assigns a technician (J3) | 200 | 400, 401, 403, 404, 409 |
| `PATCH /api/requests/:id/status` | progress / resolve / close / reopen (J3) | 200 | 400, 401, 403, 404, 409 |
| `DELETE /api/requests/:id` | requester withdraws a New request | 204 | 401, 403, 404, 409 |
| `GET /api/summary` | open / critical / overdue counts | 200 | 401 |

Full details: [`docs/api.md`](docs/api.md).

## 6. Tests and evidence

```bash
npm test                  # 54 automated tests: journeys (positive + negative), business rule, security
npm run evidence:http     # real server process: captures J1/J2/J3 requests, DB checks, restart proof
npm run evidence:screens  # real Chrome: screenshots at 375/1280 px, state before/after, axe scan, keyboard order
npm run evidence:compat   # Chrome + Edge at 320/375/768/1280/1920 px
npm run diagnose          # reproduces the "Overdue too early" diagnosis case, before and after the fix
```

The screenshot and compatibility scripts look for Chrome/Edge in the default Windows locations. Set
`CHROME_PATH` (and `EDGE_PATH`) on other systems.

| Folder | Contents |
|   |   |
| `evidence/ui/` | screenshots (narrow 375 px, wide 1280 px), `state before after.json` |
| `evidence/http/` | captured requests/responses for auth, J1, J2, J3, DELETE + `SUMMARY.md` |
| `evidence/validation/` | server side validation cases for J2 |
| `evidence/quality/` | test results, accessibility scan, keyboard walkthrough, compatibility, console log |
| `evidence/security/` | access control, injection / XSS / headers, rate limiting |
| `evidence/diagnosis/` | insufficient evidence diagnosis + defect before/after |

## 7. Project structure

```
src/server/            Express API
  server.js            entry point (npm start)
  app.js               builds the app: helmet, JSON parsing, routes, static files, error handler
  config.js            environment settings
  db.js                opens SQLite and applies db/schema.sql
  repository.js        all SQL (parameterized) + role based visibility
  priority.js          Crop Risk Priority Score, deadlines, overdue
  validation.js        server side validation rules
  auth.js              bcrypt, session cookie, requireAuth / requireRole
  routes/auth.js       login, logout, me, technicians
  routes/requests.js   J1, J2, J3, DELETE, summary + status workflow
src/public/            front end (no framework)
  index.html           semantic page: login, summary, filters, board, detail, report dialog
  css/styles.css       mobile first responsive layout (cards < 760 px, table >= 760 px)
  js/api.js            HTTP layer (fetch)
  js/state.js          explicit state object + derived data
  js/render.js         state  > DOM (textContent only)
  js/main.js           events  > API  > state  > render
db/schema.sql          tables, constraints, indexes
db/seed.js             reproducible seed data (5 users, 12 requests)
tests/                 node:test + supertest
scripts/               db reset + evidence capture scripts
docs/                  architecture, API, data, security, testing, diagnosis, defects, traceability, demo script
evidence/              captured evidence (see above)
report/                final report (DOCX + PDF)
presentation/          slides
```

## 8. Security controls (summary)

bcrypt password hashes · random session token in an `HttpOnly; SameSite=Strict` cookie (only its SHA 256 hash is stored) ·
server side role checks on every route · parameterized SQL · output rendered with `textContent` · `helmet` security
headers (CSP, nosniff, frame protection) · login rate limiting (10 failed attempts / 15 min) · 10 kB JSON body limit ·
no secrets in the repository (`.env` is git ignored). Details and evidence: [`docs/security.md`](docs/security.md).

## 9. Known limitations

See [`docs/defect log.md`](docs/defect log.md) → *Open defects and next actions*. In short: there are no notifications,
no IoT integration, no password reset or user management (accounts come from the seed), the rate limiter is
in memory (it resets on restart), and the app runs locally over HTTP (set `COOKIE_SECURE=true` behind HTTPS).
