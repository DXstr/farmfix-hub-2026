# Security: threats, controls and verification

The course asks for **relevant threats, implemented controls, and evidence that verifies those controls**.
Every control below is checked by an automated test (`tests/security.test.js`, `tests/api.journeys.test.js`)
and/or by a captured request in `evidence/security/`.

| # | Threat (OWASP Top 10 2021 category) | What could happen in FarmFix Hub | Control implemented | Where | Verified by |
|---|---|---|---|---|---|
| S1 | Broken access control (A01) | A worker changes a status or reads other workers' requests; a technician progresses someone else's job | Role and identity are read from the **server session**; `requireRole('manager')` on assign; assignee check on status; visibility clause on every query; the UI hiding a button is *not* relied on | `auth.js`, `routes/requests.js`, `repository.js visibilityClause` | tests "J3: access control…", "role comes from the server session"; `evidence/security/access-control.md` (403 and the row unchanged) |
| S2 | Injection (A03) | `q=' OR 1=1 --` returns everybody's data or drops a table | **Parameterized SQL only** (`?` / `@name`); LIKE wildcards escaped; filter values checked against allow-lists | `repository.js`, `validation.js` | tests "SQL injection in search…", "…in login", "LIKE wildcards…"; `evidence/security/injection-xss-headers.md` |
| S3 | Cross-site scripting (A03) | A description like `<img src=x onerror=alert(1)>` runs in the manager's browser | All data rendered with `textContent`/`createElement` (no `innerHTML`); **Content-Security-Policy** `script-src 'self'` blocks inline scripts | `render.js`, `app.js` (helmet) | tests "XSS payload is stored and returned as plain text", "front-end never uses innerHTML" (scans the source), "security headers…" |
| S4 | Identification & authentication failures (A07) | Password guessing; stolen database reveals passwords; session theft | bcrypt hashes (cost 10); same 401 message and similar timing for unknown user vs wrong password; **rate limit 10 failed logins / 15 min / IP → 429**; 256-bit random session token; only its SHA-256 hash is stored; 8 h expiry; logout deletes the session | `auth.js`, `routes/auth.js` | tests "passwords are stored as bcrypt hashes", "session tokens are stored hashed", "forged / expired session cookie -> 401", "login rate limiting"; `evidence/security/rate-limit.md` |
| S5 | Cross-site request forgery | Another site makes the logged-in manager's browser send a PATCH | Session cookie is `SameSite=Strict` (not sent on cross-site requests); the API only accepts JSON bodies | `auth.js cookieHeader` | test "login: valid credentials…" asserts `SameSite=Strict` and `HttpOnly` |
| S6 | Security misconfiguration (A05) | Clickjacking, MIME sniffing, stack traces leaking, framework fingerprinting | `helmet()` (CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options`/`frame-ancestors`, etc.); `x-powered-by` disabled; error handler returns generic JSON (no stack) | `app.js` | tests "security headers…", "malformed JSON -> 400 (controlled error, no stack trace)" |
| S7 | Insecure design / business-rule tampering (A04) | A worker sends `priority_score: 9` to jump the queue, or `status: "resolved"` | Server whitelists accepted fields and **always recomputes** the priority; status only changes through the workflow table | `validation.js`, `routes/requests.js` | test "J2: tampered priority/status/requester fields… are ignored"; `evidence/validation/J2-server-validation.md` |
| S8 | Resource exhaustion | Huge JSON bodies | `express.json({ limit: '10kb' })` → 413 | `app.js` | test "oversized JSON body -> 413" |
| S9 | Sensitive data exposure / secrets in the repo (A02) | Password hashes in API responses; real credentials committed | API never selects `password_hash` into responses; `.env` git-ignored, only `.env.example`; demo passwords are seed data and documented as such | `repository.js`, `.gitignore` | tests "login: … user without password hash", "no secrets committed" |

## Residual risks (stated honestly)

- **HTTP only on localhost.** Cookies are not `Secure` by default because the app runs on `http://localhost`. In production set
  `COOKIE_SECURE=true` and serve it over HTTPS.
- **The rate limiter is in memory.** It resets when the server restarts and does not work across several server instances.
- **No password policy, reset or account lockout per user.** Accounts come only from the seed.
- **No CSRF token.** The protection relies on `SameSite=Strict`, which all current major browsers support.
- **No audit of failed authorization attempts.** A 403 is returned but not logged to a security log.
- **Dependencies** were checked with `npm audit` at build time (0 vulnerabilities reported on 2026-12-18). This can change.
