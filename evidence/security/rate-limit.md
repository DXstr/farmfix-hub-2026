# Login rate limiting

Captured by `npm run evidence:http` on 2026-12-17T23:34:52.550Z against the real server process (http://localhost:3456, pid 10460) and a freshly seeded SQLite file.

Default limit: 10 failed attempts per IP per 15 minutes (LOGIN_RATE_LIMIT). Successful logins are not counted (skipSuccessfulRequests).

- attempt 1: 401
- attempt 2: 401
- attempt 3: 401
- attempt 4: 401
- attempt 5: 401
- attempt 6: 401
- attempt 7: 401
- attempt 8: 401
- attempt 9: 401
- attempt 10: 401
- attempt 11: 429
