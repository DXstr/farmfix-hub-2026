# Requirements traceability matrix

This matrix maps every requirement in *Project Rules and Milestones* (course_materials) to the implementation and the evidence.
Paths are relative to the repository root.

## 1. What the application must do

| Requirement | How FarmFix Hub meets it | Implementation | Evidence |
|---|---|---|---|
| **J1** Browse, search, filter or inspect records | Board with keyword search, status/priority/asset filters, 3 sort orders, detail panel with status timeline, live counter, empty state, role-scoped visibility | `src/public/index.html` (#filters, #board-table, #detail), `js/main.js`, `routes/requests.js GET /`, `GET /:id`, `repository.listRequests` | `evidence/http/J1-browse.md`, `evidence/ui/03…08*.png`, `evidence/ui/state-before-after.json`, tests "J1: …" |
| **J2** Form → server validates → persistent record | "Report a problem" dialog; server validation; priority computed on the server; 201 + Location; record + history saved in SQLite | `index.html #report-form`, `validation.validateNewRequest`, `priority.computePriority`, `repository.createRequest` | `evidence/http/J2-create.md` (incl. restart), `evidence/validation/J2-server-validation.md`, `evidence/ui/09–11*.png`, tests "J2: …" |
| **J3** Authorized user updates/resolves/progresses | Manager assigns, closes, reopens; only the assigned technician starts and resolves (note required); forward-only workflow | `routes/requests.js` PATCH `/assign`, `/status`, workflow tables | `evidence/http/J3-update.md` (before/after rows), `evidence/security/access-control.md`, `evidence/ui/12–15*.png`, tests "J3: …" |
| Complete journey browser → HTTP → validation/logic → stored data → response → UI | Documented with a sequence diagram; demonstrated in the demo script | `docs/architecture.md` §2 | `docs/demo-script.md`, J2/J3 evidence files show request, DB rows and UI |

## 2. Minimum technical requirements

| Requirement | Implementation | Evidence |
|---|---|---|
| Meaningful HTML | Landmarks, headings, `table` with `caption`/`th scope`, `dl` for stats/details, `ol` timeline, `dialog` | `src/public/index.html` |
| Labeled forms | Every input has a `<label>`; urgency radios in `fieldset/legend`; errors linked by `aria-describedby` | `index.html`, `render.showFieldErrors` |
| Responsive narrow + wide | Mobile-first CSS; cards < 760 px, table ≥ 760 px, side panel ≥ 1100 px | `css/styles.css` | `evidence/ui/*-375.png`, `*-1280.png`, `evidence/quality/compatibility.md` |
| Keyboard / accessibility | Logical tab order, visible focus, skip link, live regions, native dialog | `index.html`, `styles.css` | `evidence/quality/keyboard-walkthrough.md`, `accessibility-axe.md` (0 violations) |
| Clear event handling | Delegated listeners, debounced search, stale-response guard | `js/main.js` | code |
| Explicit application state | single `state` object + `setState/subscribe` | `js/state.js` | `evidence/ui/state-before-after.json` |
| Modular responsibilities | api / state / render / main | `src/public/js/*` | `docs/architecture.md` §3 |
| Rendering matches state | `renderAll(state)` on every change; counter derived from state | `js/render.js` | state JSON vs screenshot 05 |
| Routes, methods, status codes, parsing, controlled errors | REST routes; 200/201/204/400/401/403/404/409/413/429/500 | `routes/*.js`, `app.js` error handler | `docs/api.md`, `evidence/http/*` |
| CRUD | Create POST, Read GET, Update PATCH, Delete DELETE | `repository.js` | `docs/data-model.md`, `evidence/http/DELETE-withdraw.md` |
| Data survives restart | SQLite file | `db.js` | test "survives a restart"; `evidence/http/J2-create.md` (new PID) |
| Positive & negative tests | 54 automated tests | `tests/` | `evidence/quality/test-results.txt` |
| Business-rule test | Priority score, levels, deadlines, overdue | `tests/priority.test.js` | same |
| Compatibility / accessibility checks | Chrome + Edge × 5 widths; axe-core; keyboard | `scripts/compat-check.js`, `capture-screenshots.js` | `evidence/quality/` |
| Regression checking | Checklist R1–R10, re-run before tagging | `docs/testing.md` §6 | `evidence/quality/test-results.txt`, `evidence/http/SUMMARY.md` |
| Security: threats, controls, verification | 9 threats/controls with tests | `docs/security.md` | `tests/security.test.js`, `evidence/security/` |

## 3. Rules and restrictions

| Rule | How it is respected |
|---|---|
| Not client-only, not in-memory | Express server + SQLite file |
| Validate on the server before changing data | `validation.js`; all checks happen before any INSERT/UPDATE; the browser validation was removed from action forms (defect D2) |
| A 2xx status doesn't prove the business result | Tests compare stored rows / direct SQL; HTTP evidence includes direct DB queries |
| Diagnosis case with insufficient initial evidence | `docs/diagnosis-overdue-too-early.md` + `evidence/diagnosis/overdue-before-after.md` |
| Meaningful repository history, no secrets | Git history with small commits; `.env` ignored; `.env.example` only. **The team must push it to the course GitHub repository.** |
| Final tagged version runs locally with tested setup | Tag `v1.1`; clean-install test in `evidence/quality/clean-install.txt` |
| Every student explains their own work | `docs/individual-contributions.md` (Haneen: front end + J1; Ayman: server/database + J3), report §15 |
| Extras don't replace mandatory functionality | No extra frameworks/cloud/AI features; scope matches the proposal |

## 4. Milestones

| Gate | Expected | Where |
|---|---|---|
| M0 | domain, roster, repo, scope, README, J1–J3 | `course_materials/FarmFix_Hub_Project_Proposal (1).docx`, `README.md` |
| M1 | semantic responsive interface, labeled forms, state plan, history | `src/public/`, `docs/architecture.md` §3, git log |
| M2 | event → state → derived → render; modular JS; one defect diagnosed + fixed with before/after | `js/*`, `docs/defect-log.md` D1 + `evidence/diagnosis/D1-*` |
| M3 | integration, HTTP contract, server validation, persistence, end-to-end journey | `src/server/`, `docs/api.md`, `evidence/http/` |
| M4 | accessibility/compatibility, regression, security verified, business-rule test, insufficient-evidence diagnosis, open defects | `evidence/quality/`, `docs/testing.md`, `docs/security.md`, `tests/priority.test.js`, `docs/diagnosis-overdue-too-early.md`, `docs/defect-log.md` |
| M5 | tagged version, tested setup, reproducible J1–J3, evidence, report, slides/demo script, defense readiness | tag `v1.1`, `submission/` |

## 5. Final submission checklist (from the rules, section 5)

| Item | Location |
|---|---|
| README: prerequisites, tested setup/run, three journeys | `README.md` §1–3 |
| Source + configuration + schema + seed | `src/`, `package.json`, `package-lock.json`, `.env.example`, `db/schema.sql`, `db/seed.js` |
| Evidence in clearly named folders (UI, HTTP, validation, quality, security) | `evidence/ui`, `evidence/http`, `evidence/validation`, `evidence/quality`, `evidence/security` (+ `evidence/diagnosis`) |
| Report: scope, structure, decisions, API/validation, data, quality/security tests, diagnosis, limitations, individual contributions | `report/FarmFix_Hub_Project_Report.docx` / `.pdf` |
| Slides + concise demo script; final tag/hash recorded | `presentation/FarmFix_Hub_Presentation.pptx`, `docs/demo-script.md`, `submission/SUBMISSION_CHECKLIST.md` |
