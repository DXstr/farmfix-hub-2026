# HTTP evidence run — summary of checks

Run on 2026-12-17T23:48:48.352Z with Node v26.12.1.

| Result | Check | Expected | Actual |
|---|---|---|---|
| PASS | login missing fields | expected 400 | got 400 |
| PASS | login wrong password | expected 401 | got 401 |
| PASS | J1 list open | expected 200 | got 200 |
| PASS | J1 filtered | expected 200 | got 200 |
| PASS | J1 API rows equal DB rows | expected true | got true |
| PASS | J1 requester scoping | expected true | got true |
| PASS | J1 detail | expected 200 | got 200 |
| PASS | J1 unknown id | expected 404 | got 404 |
| PASS | J1 other requester | expected 403 | got 403 |
| PASS | J1 no session | expected 401 | got 401 |
| PASS | J1 bad filter | expected 400 | got 400 |
| PASS | summary | expected 200 | got 200 |
| PASS | J2 create | expected 201 | got 201 |
| PASS | J2 server score | expected 9 | got 9 |
| PASS | J2 tampered priority ignored | expected 3 | got 3 |
| PASS | J2 tampered status ignored | expected new | got new |
| PASS | J2 Empty description | expected 400 | got 400 |
| PASS | J2 Description shorter than 15 characters | expected 400 | got 400 |
| PASS | J2 Invalid urgency | expected 400 | got 400 |
| PASS | J2 Missing location | expected 400 | got 400 |
| PASS | J2 Unknown asset type | expected 400 | got 400 |
| PASS | J2 Everything missing | expected 400 | got 400 |
| PASS | J2 malformed JSON | expected 400 | got 400 |
| PASS | J2 duplicate | expected 409 | got 409 |
| PASS | J2 no session | expected 401 | got 401 |
| PASS | J2 persists after restart | expected 200 | got 200 |
| PASS | J2 same description after restart | expected Second pump in North Field D is leaking oil and losing pressure. | got Second pump in North Field D is leaking oil and losing pressure. |
| PASS | J3 requester cannot assign | expected 403 | got 403 |
| PASS | J3 technician cannot assign | expected 403 | got 403 |
| PASS | J3 assign | expected 200 | got 200 |
| PASS | J3 other technician | expected 403 | got 403 |
| PASS | J3 skip step | expected 409 | got 409 |
| PASS | J3 start | expected 200 | got 200 |
| PASS | J3 missing note | expected 400 | got 400 |
| PASS | J3 resolve | expected 200 | got 200 |
| PASS | J3 close | expected 200 | got 200 |
| PASS | DELETE not owner | expected 403 | got 403 |
| PASS | DELETE not new | expected 409 | got 409 |
| PASS | DELETE ok | expected 204 | got 204 |
| PASS | DELETE gone | expected 404 | got 404 |
| PASS | SQLi returns no rows | expected 0 | got 0 |
| PASS | XSS stored as text | expected 201 | got 201 |
| PASS | rate limit reached -> 429 | expected 429 | got 429 |

43 of 43 checks passed.
