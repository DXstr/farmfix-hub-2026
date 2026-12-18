# Demo script (about 8–10 minutes)

Split: **Haneen** presents the front end, J1 and the form side of J2. **Ayman** presents the server, validation result, persistence and J3. Both take questions.

**Before the demo (2 min, do it before you are called):**
1. `npm install` (once), then `npm run db:reset`, then `npm start`.
2. Open Chrome at `http://localhost:3000`. Open DevTools → **Network** tab (filter: Fetch/XHR) and dock it at the bottom.
3. Keep a terminal open in the project folder for `curl` and SQLite checks. Keep `docs/api.md` open in an editor.
4. Run `git log --oneline -1` and `git describe --tags` and say the version aloud: **v1.1** (hash in `submission/SUBMISSION_CHECKLIST.md`).

| # | Who speaks | Show | Say (short) |
|---|---|---|---|
| 1 | Haneen | Title slide → problem slide | "Faults on a farm are reported by phone and get lost. A pump failing at flowering can ruin a harvest while minor issues are fixed first. FarmFix Hub ranks every request by crop risk." |
| 2 | Ayman | Architecture slide | "Browser with vanilla JS modules → Express API → SQLite file. One explicit state object; render from state." |
| 3 | Haneen | Sign in as `manager` / `FarmFix2026!` | Point at the summary counters (Open, Critical, Overdue) and the priority badges. |
| 4 | Haneen | **J1:** type `pump` in Search, choose Priority = Critical | "The board refreshes without reloading." In Network show `GET /api/requests?status=open&priority=critical&q=pump` → **200** with a JSON array. Point at the counter "1 of 12 requests". |
| 5 | Haneen | Console: `window.farmfix.state.filters` | "This is the explicit state the board was rendered from." |
| 6 | Haneen | Click **#1** → detail + timeline | "Detail comes from `GET /api/requests/1`, including the status history." |
| 7 | Haneen | Resize to phone width (DevTools device toolbar, 375 px) | "Below 760 px the table becomes cards. CSS only." |
| 8 | Haneen | Log out → sign in as `worker.nour` → **Report a problem** → submit with location `G` and description `too short` | "Field errors come from the **server**: the form has `novalidate`." Network: `POST /api/requests` → **400** with `details`. |
| 9 | Haneen | Fill in correctly: `North Field D`, Irrigation pump, Tomato, Flowering, High, a proper description → Submit | Network: **201 Created**. Flash: "Request #13 received — Priority: Critical (score 9), fix within 4 hours." "The score is 3 + 3 + 3 = 9, computed on the server." |
| 10 | Haneen | Submit the same pump in `north field d` again | **409**: "duplicate open request for the same asset in the same field, case-insensitive." |
| 11 | Ayman | Terminal: `curl.exe -i -X POST http://localhost:3000/api/requests -H "Content-Type: application/json" -d "{}"` (in PowerShell type `curl.exe`, not `curl`) | **401**: "Without a session the API refuses. The browser is not the protection." |
| 12 | Ayman | Stop the server (Ctrl+C), `npm start` again, refresh, open #13 | "Still there: it is stored in the SQLite file." Optional: `node -e "const D=require('better-sqlite3');console.log(new D('data/farmfix.db').prepare('select id,status,priority_score,deadline_at from requests where id=13').get())"` |
| 13 | Ayman | **J3:** sign in as `manager` → open #13 → assign **Salma Fathy** | Network: `PATCH /api/requests/13/assign` → **200**. Timeline gets "New → Assigned". |
| 14 | Ayman | Sign in as `tech.tarek` → he does not see #13 (not assigned). In a terminal, show that the 403 is real (optional: `evidence/security/access-control.md`). | "Another technician gets **403**." |
| 15 | Ayman | Sign in as `tech.salma` → open #13 → **Start work** → **Mark resolved** with an empty note | **400**: note required. Then write a note → **200**. Badge "Resolved", the Overdue flag is gone, counters drop. |
| 16 | Ayman | Sign in as `manager` → open #13 → **Close request** | Timeline shows the full path New → Assigned → In progress → Resolved → Closed. |
| 17 | Ayman | Terminal: `npm test` | "54 tests: journeys, positive and negative cases, the business rule, and security." |
| 18 | Haneen | Slide: diagnosis case | "A screenshot and a 200 were not enough. We needed the stored deadline, the server time zone and logs. Root cause: zone-less timestamps parsed as local time. Fix: ISO UTC with Z." `npm run diagnose` |
| 19 | Both | Slide: limitations & future work, then questions | Be honest about the limits (see `docs/defect-log.md`). |

**If something fails during the demo:**
- Port busy → `PORT=4000 npm start` (PowerShell: `$env:PORT=4000; npm start`).
- Login says "Too many login attempts" → restart the server (the limiter is in memory).
- Data looks odd → `npm run db:reset` (seed timestamps are relative to "now").
- No internet is needed at any point.
