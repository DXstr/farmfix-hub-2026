# Quality: testing, accessibility, compatibility and regression

## 1. Test strategy

| Level | Tool | File | What it proves |
|---|---|---|---|
| Business-rule unit tests | `node:test` | `tests/priority.test.js` (10 tests) | Score table, level boundaries, deadlines, **all 84 combinations**, overdue boundaries, resolved/closed never overdue, time-zone independence |
| API journey tests (positive + negative) | `node:test` + `supertest` | `tests/api.journeys.test.js` (31 tests) | J1/J2/J3/DELETE/summary/auth. Every success test also **checks the stored rows**, because a 200 alone does not prove the result is correct |
| Security tests | `node:test` + `supertest` | `tests/security.test.js` (13 tests) | Each control in `docs/security.md` |
| Real-server HTTP evidence | `fetch` against the real process | `scripts/capture-http-evidence.js` (43 checks) | Same journeys over real HTTP; DB cross-checks; **process restart** persistence |
| Real-browser UI evidence | Chrome via `puppeteer-core` | `scripts/capture-screenshots.js` | Screenshots, explicit state before/after, keyboard focus order, axe-core scan |
| Compatibility | Chrome + Edge | `scripts/compat-check.js` | 10 runs (2 browsers × 5 widths) |
| Diagnosis reproduction | child processes with different `TZ` | `scripts/diagnose-overdue.js` | Before/after for the "Overdue too early" case |

Each test file builds its own temporary, freshly seeded SQLite file (`tests/helpers.js`), so tests never touch `data/farmfix.db`
and can run in any order. The clock is injected (`createApp({ now })`), so overdue logic is tested without waiting.

Run everything:

```bash
npm test
npm run evidence        # http + screens + compat + diagnose (needs Chrome/Edge)
```

## 2. Latest results (real output)

- `npm test`: **54 tests, 54 passed, 0 failed**. Full output: `evidence/quality/test-results.txt`.
- `npm run evidence:http`: **43 of 43 checks passed** (`evidence/http/SUMMARY.md`).
- `npm run evidence:compat`: **10 of 10 runs passed** (`evidence/quality/compatibility.md`).
- axe-core (WCAG 2 A/AA + best practice): **0 violations** on the board with the detail panel open and on the report dialog
  with validation errors (`evidence/quality/accessibility-axe.md`).

## 3. Positive and negative cases per journey (summary)

| Journey | Positive | Negative |
|---|---|---|
| Auth | valid login → 200, cookie flags | missing fields 400, wrong password 401, unknown user 401 (same message), forged/expired cookie 401, rate limit 429 |
| J1 | list, role scoping, combined filters = direct DB query, asset filter, detail + history, overdue derivation | no session 401, bad filter 400, unknown id 404, non-numeric id 404, other user's request 403, empty result |
| J2 | 201 + computed score + stored row + history; trimming; survives restart | 9 invalid-field cases → 400 with exactly that field; malformed JSON 400; duplicate 409; no session 401; oversized 413; tampered priority ignored |
| J3 | full workflow `new→assigned→in_progress→resolved→closed` with history; overdue clears and counters drop; reopen | other technician 403, requester 403, manager doing technician steps 403, skip step 409, backwards 409, close open 409, reassign in-progress 409, missing note 400, invalid status 400, invalid technician 400, unknown id 404 |
| DELETE | own `new` request → 204, row and history gone | not `new` 409, other requester 403, manager 403, unknown 404 |

## 4. Accessibility checks

Automated (done, real output in `evidence/quality/`):
- axe-core scan: 0 violations (see above).
- Keyboard-only: the Tab order is logical (Report → Search → Status → Priority → Asset → Sort → Clear → each request); a request opens with
  Enter and focus moves to the detail panel; Esc closes the report dialog (`keyboard-walkthrough.md`, `compatibility.md`).

Built-in by design: labels for every control, `fieldset/legend` for urgency, `aria-invalid` + `aria-describedby` error messages,
`aria-live` counter and flash messages, skip link, visible focus outline, 44 px targets, colour is never the only signal (badges carry
text: "Critical · 9", "Overdue").

Manual checks the team should still do before the demo (**not yet verified**):
- [ ] Screen reader pass with NVDA (Windows) or VoiceOver (macOS) through J1 → J2 → J3.
- [ ] Browser zoom 200% at 1280 px. Reflow is expected to work, since that equals a 640 px layout, which the 375 px and 768 px runs cover.
- [ ] Firefox and Safari (not installed on the test machine).

## 5. Compatibility

Automated: Chrome 158 and Edge 159 at 320, 375, 768, 1280 and 1920 px, all passed (sign-in, board, filter, detail, dialog, Esc,
**no horizontal scrolling**, no JS errors). The code uses only widely supported features: ES modules, `fetch`, CSS Grid, `<dialog>`
(supported in all current browsers since 2022), and `:focus-visible`.

## 6. Regression checklist (re-run at every milestone and before tagging)

| # | Check | How | Last run 2026-12-18 |
|---|---|---|---|
| R1 | All automated tests pass | `npm test` | 54/54 pass |
| R2 | Clean setup works from scratch | delete `node_modules` and `data/`, then `npm install && npm run db:reset && npm start` | pass (see §7) |
| R3 | J1: filter `pump` + Critical shows only matching rows; counter correct | UI or `npm run evidence:screens` | pass |
| R4 | J2: valid report → 201 and correct priority; invalid → field errors; duplicate → 409 | UI / `npm run evidence:http` | pass |
| R5 | J3: assign → start → resolve (note) → close; timeline + counters update | UI / `npm run evidence:http` | pass |
| R6 | Access control: wrong role gets 403 and nothing changes | `npm run evidence:http` | pass |
| R7 | Data survives restart | `npm run evidence:http` (process restart) | pass |
| R8 | Narrow (375 px) and wide (1280 px) layouts, no horizontal scroll | `npm run evidence:compat` | pass |
| R9 | No console errors except intentional 4xx responses | `evidence/quality/browser-console.md` | pass |
| R10 | Overdue is time-zone independent | `npm run diagnose` | pass |

## 7. Clean-install verification

The setup steps in the README were run on a fresh copy made with `git archive` (no `node_modules`, no `data/`).
The first attempt **failed** (defect D5: npm tried to compile better-sqlite3). After the `.npmrc` fix the clean copy installs,
seeds, passes 54/54 tests and serves the app. Output: `evidence/quality/clean-install.txt`.
