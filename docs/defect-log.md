# Defect log, open defects and next actions

## Fixed defects (found during development and testing)

### D1 — Empty detail column on wide screens (diagnosed and fixed, before/after evidence)
- **Found by:** reviewing the 1280 px screenshot from `npm run evidence:screens`.
- **Symptom:** at widths ≥ 1100 px the board table used only part of the width, with a large empty area on the right, even when no request was selected.
- **Diagnosis:** DevTools/measurement showed `.board-layout` had `grid-template-columns: minmax(0,1fr) 380px` at all times. The 380 px track was reserved even though `#detail` was `hidden`.
- **Fix:** the two-column grid now applies only when a request is selected. `render.js` toggles the `.has-detail` class on the layout, and `styles.css` uses `.board-layout.has-detail { grid-template-columns: … }`. Commit `e64179a`.
- **Before/after evidence:** `evidence/diagnosis/D1-layout-before.png` vs `D1-layout-after.png`. Measured table width at 1280 px: **852 px before → 1248 px after** (`D1-layout-measurements.md`, generated with the stylesheet from commit `ce369d4` vs the current one).

### D2 — Server validation message never shown on the "resolve" form
- **Symptom:** while capturing evidence, submitting "Mark resolved" with an empty note did nothing visible: no message and no request in the Network tab.
- **Diagnosis:** the dynamically built form had a `required` textarea, so the **browser** blocked the submit before any request was sent. The server's 400 rule was correct but could not be seen in the UI, which makes the UI depend on browser validation alone.
- **Fix:** action forms are created with `novalidate`, so the server is the single source of truth and its 400 message is shown in `#action-error`. Evidence: `evidence/ui/13-resolve-without-note-400-1280.png`.

### D3 — Successful logins counted toward the login rate limit
- **Symptom:** in the HTTP evidence run, the limit was reached after only 5 wrong passwords, because the earlier successful logins had also been counted.
- **Impact:** on a shared farm network (one public IP), normal shift changes could lock everybody out.
- **Fix:** `skipSuccessfulRequests: true`. Only failed attempts count. Evidence: `evidence/security/rate-limit.md` (10 × 401, then 429).

### D4 — Test assumption was wrong, not the code (recorded for honesty)
- The test "LIKE wildcards are escaped" first expected `q=%` to return 0 rows. It returned 1. Investigation showed that seed request #2 really contains "0%" in its description, so the escaping **worked**. The test was corrected to expect exactly request #2.

### D5 — `npm install` failed on a clean machine (found by the clean-install test)
- **Symptom:** installing from the `git archive` of the source in an empty folder failed with `gyp ERR! find VS`, and afterwards `Cannot find module 'better-sqlite3'`. The development folder worked.
- **Diagnosis:** the npm debug log showed `info run better-sqlite3@13.2.0 install node-gyp rebuild`. npm infers that script because the package contains `binding.gyp`, and it needs Visual Studio C++ build tools. In the development folder npm had skipped the script, and the package's **prebuilt** binary (`prebuilds/win32-x64.node`) was used.
- **Fix:** a project `.npmrc` with `ignore-scripts=true` (none of our dependencies needs an install script). Also corrected the minimum Node version to **22** (required by better-sqlite3 and helmet). Commit `e09104d`.
- **Evidence:** `evidence/quality/clean-install.txt` (fresh copy: install OK, 54/54 tests, server answers 200/401/200).
- **Lesson:** "it works on my machine" is not a tested setup, which is why the rules ask for *tested* setup instructions.

### Diagnosis case with insufficient initial evidence
See [`diagnosis-overdue-too-early.md`](diagnosis-overdue-too-early.md).

## Open defects / limitations and next actions

| # | Item | Severity | Next action |
|---|---|---|---|
| O1 | Rate-limit counters are in memory; they reset on restart and are per process | Low (local app) | Use a persistent store (SQLite table or Redis) if deployed |
| O2 | Cookies are not `Secure` by default (local HTTP) | Medium in production | Serve over HTTPS and set `COOKIE_SECURE=true` |
| O3 | No user management or password reset; accounts come from the seed | Medium | Add an admin screen and a reset flow |
| O4 | Reopened requests keep the original deadline, so they usually show Overdue at once | Low | Decide the business rule with the farm manager (new deadline on reopen?) |
| O5 | No notifications (SMS/e-mail) | Out of scope by design | Future work |
| O6 | Screen-reader and Firefox/Safari checks not yet done | Low | Manual pass before the demo (see `docs/testing.md` §4) |
| O7 | The board loads all matching rows (no pagination) | Low at farm scale | Add `limit/offset` when > a few hundred requests |
| O8 | A technician who creates a request does not see it on their board unless it is assigned to them (visibility is "assigned work") | Low | Consider "assigned to me OR reported by me" for technicians |
