# Authentication evidence

Captured by `npm run evidence:http` on 2026-12-17T23:34:50.934Z against the real server process (http://localhost:3456, pid 10460) and a freshly seeded SQLite file.

Login success, controlled failures and logout.

### Missing fields -> 400

```http
POST /api/login
Content-Type: application/json

{}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=9, reset=900
ratelimit-policy: 10;w=900

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "username",
      "message": "Username is required."
    },
    {
      "field": "password",
      "message": "Password is required."
    }
  ]
}
```

### Wrong password -> 401

```http
POST /api/login
Content-Type: application/json

{"username":"manager","password":"wrong"}
```

**Response: 401 Unauthorized**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=8, reset=900
ratelimit-policy: 10;w=900

{
  "error": "Invalid username or password."
}
```

### Valid login -> 200 + httpOnly SameSite=Strict cookie

```http
POST /api/login
Content-Type: application/json

{"username":"manager","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=7, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 1,
    "username": "manager",
    "display_name": "Mona Adel",
    "role": "manager"
  }
}
```

### Login as worker.omar

```http
POST /api/login
Content-Type: application/json

{"username":"worker.omar","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=7, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 4,
    "username": "worker.omar",
    "display_name": "Omar Khaled",
    "role": "requester"
  }
}
```

### Login as worker.nour

```http
POST /api/login
Content-Type: application/json

{"username":"worker.nour","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=7, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 5,
    "username": "worker.nour",
    "display_name": "Nour Ibrahim",
    "role": "requester"
  }
}
```

### Login as tech.tarek

```http
POST /api/login
Content-Type: application/json

{"username":"tech.tarek","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=7, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 2,
    "username": "tech.tarek",
    "display_name": "Tarek Hassan",
    "role": "technician"
  }
}
```

### Login as tech.salma

```http
POST /api/login
Content-Type: application/json

{"username":"tech.salma","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=7, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 3,
    "username": "tech.salma",
    "display_name": "Salma Fathy",
    "role": "technician"
  }
}
```

### Login as worker.nour

```http
POST /api/login
Content-Type: application/json

{"username":"worker.nour","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=9, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 5,
    "username": "worker.nour",
    "display_name": "Nour Ibrahim",
    "role": "requester"
  }
}
```

### Login as manager

```http
POST /api/login
Content-Type: application/json

{"username":"manager","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=9, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 1,
    "username": "manager",
    "display_name": "Mona Adel",
    "role": "manager"
  }
}
```

### Login as tech.salma

```http
POST /api/login
Content-Type: application/json

{"username":"tech.salma","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=9, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 3,
    "username": "tech.salma",
    "display_name": "Salma Fathy",
    "role": "technician"
  }
}
```

### Login as tech.tarek

```http
POST /api/login
Content-Type: application/json

{"username":"tech.tarek","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=9, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 2,
    "username": "tech.tarek",
    "display_name": "Tarek Hassan",
    "role": "technician"
  }
}
```

### Login as worker.omar

```http
POST /api/login
Content-Type: application/json

{"username":"worker.omar","password":"FarmFix2026!"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
set-cookie: ffh_session=<64 hex chars redacted>; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
ratelimit: limit=10, remaining=9, reset=900
ratelimit-policy: 10;w=900

{
  "user": {
    "id": 4,
    "username": "worker.omar",
    "display_name": "Omar Khaled",
    "role": "requester"
  }
}
```
