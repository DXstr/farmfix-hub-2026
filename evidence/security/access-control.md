# Access-control evidence (broken access control prevention)

Captured by `npm run evidence:http` on 2026-12-17T23:48:47.186Z against the real server process (http://localhost:3456, pid 27652) and a freshly seeded SQLite file.

The role is read from the server session; every refused call below changed nothing in the database.

### Requester tries to assign -> 403

```http
PATCH /api/requests/13/assign
Content-Type: application/json

{"technician_id":3}
```

**Response: 403 Forbidden**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Your role is not allowed to perform this action."
}
```

### Technician tries to assign -> 403

```http
PATCH /api/requests/13/assign
Content-Type: application/json

{"technician_id":2}
```

**Response: 403 Forbidden**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Your role is not allowed to perform this action."
}
```

### Another technician (tech.tarek) tries to progress it -> 403

```http
PATCH /api/requests/13/status
Content-Type: application/json

{"status":"in_progress"}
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
