# DELETE — requester withdraws a New request

Captured by `npm run evidence:http` on 2026-12-17T23:48:47.537Z against the real server process (http://localhost:3456, pid 27652) and a freshly seeded SQLite file.

Completes CRUD.

### worker.omar tries to withdraw worker.nour's request #6 -> 403

```http
DELETE /api/requests/6
```

**Response: 403 Forbidden**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "You are not allowed to view this request."
}
```

### worker.omar tries to withdraw #1 (in progress) -> 409

```http
DELETE /api/requests/1
```

**Response: 409 Conflict**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Only a request that is still New can be withdrawn."
}
```

### worker.omar withdraws his New request #2 -> 204

```http
DELETE /api/requests/2
```

**Response: 204 No Content**

```
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

null
```

### Reading it again -> 404

```http
GET /api/requests/2
```

**Response: 404 Not Found**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Request not found."
}
```

### Row is gone and its history cascaded (direct SQLite query)

```sql
SELECT (SELECT COUNT(*) FROM requests WHERE id = 2) AS request_rows, (SELECT COUNT(*) FROM status_history WHERE request_id = 2) AS history_rows
```

```json
[
  {
    "request_rows": 0,
    "history_rows": 0
  }
]
```
