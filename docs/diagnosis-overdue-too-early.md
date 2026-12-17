# Diagnosis case: "Some requests show Overdue too early"

The course requires a diagnosis case **where the initial evidence is not enough to identify the root cause**, with an explanation
of what further evidence is needed. This is the case planned in our proposal.

## 1. Symptom (initial report)

> "The board shows request #2 as **Overdue**, but it was reported less than 4 hours ago and it is Critical (4-hour deadline)."

## 2. Initial evidence and why it is NOT enough

| Evidence we have at first | What it tells us | What it does *not* tell us |
|---|---|---|
| A screenshot of the board with a red "Overdue" badge | The UI shows the flag | Whether the flag is wrong, or the user's idea of the time is wrong |
| `GET /api/requests/2` → **200 OK** with `"overdue": true` | The server computed `true` and the request "succeeded" | **Why** it computed `true`. A 200 means the call worked, not that the business result is correct |
| The user's statement "it was less than 4 hours ago" | A claim | It depends on which clock and which time zone the user means |

Several root causes would all produce exactly this same screenshot and the same 200 response:
1. The wrong deadline was **computed** (for example the priority-level → hours table is wrong).
2. The right deadline was **stored in an ambiguous format** and later **parsed in a different time zone**.
3. The **server clock** is wrong (NTP drift, wrong system time).
4. The **browser clock** is wrong. This would only affect the relative text ("2 h ago"), not the server's flag.
5. The request was created with a different priority than the user thinks (for example the urgency was changed).

## 3. Further evidence needed (and how we collect it)

| # | Evidence | How | Distinguishes |
|---|---|---|---|
| E1 | The **raw stored values** `created_at`, `deadline_at`, `priority_level` | `SELECT created_at, deadline_at, priority_level FROM requests WHERE id = 2;` | Cause 1 (is deadline − created = 4 h?) and cause 5 |
| E2 | The **server's time zone and current time** | `node -e "console.log(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date().toISOString())"` | Causes 2 and 3 |
| E3 | **Request logs with timestamps** of the POST that created it and the GET that showed Overdue | server console / access log | When "now" was on the server at each step |
| E4 | How the code **parses** `deadline_at` | read `isOverdue()`; run the same parse in other `TZ` values | Cause 2 |
| E5 | The browser's time and zone | DevTools: `new Date().toString()` | Cause 4 |

## 4. Root cause (reproduced)

> **Honesty note:** this was the failure mode we planned for in the proposal. The shipped code was written with the fix from the
> start. To show the diagnosis with real before/after evidence, the defective design is **reproduced in isolation** by
> `scripts/diagnose-overdue.js`; the application code itself never contained it. The real defects found and fixed during
> development are D1–D3 in [`defect-log.md`](defect-log.md).

The obvious SQLite design stores deadlines with `datetime(created_at, '+4 hours')`, which produces `2026-12-01 14:00:00`. That value
is UTC, but the string **has no time-zone marker**. JavaScript's `new Date('2026-12-01 14:00:00')` treats such a string as **local
time**. On a server set to Cairo time (UTC+2), the deadline was therefore read as 12:00 UTC, **2 hours too early**.

`npm run diagnose` reproduces it by running the same code under four `TZ` settings. Real output: `evidence/diagnosis/overdue-before-after.md`

| Server TZ | BEFORE: overdue at 13:00Z (deadline 14:00Z) | AFTER |
|---|---|---|
| UTC | false (looks fine, which is why it was missed) | false |
| Africa/Cairo | **true (2 h too early)** | false |
| Asia/Dubai | **true (4 h too early)** | false |
| America/New_York | false, but the deadline is read 5 h too late | false |

The test machine itself is set to `Africa/Cairo`, which is where the symptom shows up.

## 5. Fix

- Store every timestamp as an ISO-8601 UTC string **with `Z`** (`toISOString()`), in `routes/requests.js`, `seed.js` and `auth.js`.
  It represents the same instant in every zone. Fixed-width UTC strings also sort correctly as text.
- Compute `overdue` in one place only (`priority.js → isOverdue`) using `Date.parse` on that format.
- The browser displays times in the user's local zone with `Intl.DateTimeFormat`, but the **flag** comes from the server.

## 6. Verification after the fix

- Regression test: `tests/priority.test.js` → "overdue is time-zone independent".
- Boundary tests: exactly at the deadline is **not** overdue; one second later it is.
- API test: `tests/api.journeys.test.js` → "J1: overdue flag is derived from the deadline and the clock" moves the injected clock past
  the deadline and checks that the flag turns on.

## 7. What we learned

A successful HTTP status and a screenshot only show the *symptom*. To find the cause we needed the stored data (E1), the
environment (E2) and the code path (E4). We also needed to vary the one factor (time zone) that the first observation hid.
