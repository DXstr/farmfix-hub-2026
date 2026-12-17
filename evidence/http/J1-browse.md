# J1 Browse / discover — HTTP and data evidence

Captured by `npm run evidence:http` on 2026-12-17T23:34:51.549Z against the real server process (http://localhost:3456, pid 10460) and a freshly seeded SQLite file.

User: manager (sees all), requester (own only), technician (assigned only).

### Manager lists open requests (default board)

```http
GET /api/requests?status=open&sort=priority
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
x-total-count: 12
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "_note": "array of 10 items, first 2 shown",
  "items": [
    {
      "id": 1,
      "location": "North Field A",
      "asset_type": "irrigation_pump",
      "crop": "Tomato",
      "growth_stage": "flowering",
      "urgency": "high",
      "description": "Main irrigation pump stopped and makes a grinding noise. Tomato beds are drying out.",
      "priority_score": 9,
      "priority_level": "critical",
      "status": "in_progress",
      "requester_id": 4,
      "assignee_id": 2,
      "resolution_note": null,
      "created_at": "2026-12-17T17:34:50.393Z",
      "updated_at": "2026-12-17T18:34:50.393Z",
      "deadline_at": "2026-12-17T21:34:50.393Z",
      "resolved_at": null,
      "requester_name": "Omar Khaled",
      "assignee_name": "Tarek Hassan",
      "overdue": true
    },
    {
      "id": 4,
      "location": "South Field C",
      "asset_type": "machinery",
      "crop": "Wheat",
      "growth_stage": "harvest",
      "urgency": "high",
      "description": "Combine harvester header belt snapped during harvest; machine cannot cut.",
      "priority_score": 8,
      "priority_level": "critical",
      "status": "assigned",
      "requester_id": 5,
      "assignee_id": 2,
      "resolution_note": null,
      "created_at": "2026-12-17T20:34:50.393Z",
      "updated_at": "2026-12-17T20:49:50.393Z",
      "deadline_at": "2026-12-18T00:34:50.393Z",
      "resolved_at": null,
      "requester_name": "Nour Ibrahim",
      "assignee_name": "Tarek Hassan",
      "overdue": false
    }
  ]
}
```

### Combined filter from the proposal: status=open & priority=critical & q=pump

```http
GET /api/requests?status=open&priority=critical&q=pump
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
x-total-count: 12
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

[
  {
    "id": 1,
    "location": "North Field A",
    "asset_type": "irrigation_pump",
    "crop": "Tomato",
    "growth_stage": "flowering",
    "urgency": "high",
    "description": "Main irrigation pump stopped and makes a grinding noise. Tomato beds are drying out.",
    "priority_score": 9,
    "priority_level": "critical",
    "status": "in_progress",
    "requester_id": 4,
    "assignee_id": 2,
    "resolution_note": null,
    "created_at": "2026-12-17T17:34:50.393Z",
    "updated_at": "2026-12-17T18:34:50.393Z",
    "deadline_at": "2026-12-17T21:34:50.393Z",
    "resolved_at": null,
    "requester_name": "Omar Khaled",
    "assignee_name": "Tarek Hassan",
    "overdue": true
  }
]
```

### Same query run directly on the database (direct SQLite query)

```sql
SELECT id, location, asset_type, priority_level, status FROM requests
WHERE status NOT IN ('resolved','closed') AND priority_level = 'critical'
  AND (description LIKE '%pump%' OR location LIKE '%pump%' OR crop LIKE '%pump%' OR asset_type LIKE '%pump%')
ORDER BY priority_score DESC, deadline_at ASC
```

```json
[
  {
    "id": 1,
    "location": "North Field A",
    "asset_type": "irrigation_pump",
    "priority_level": "critical",
    "status": "in_progress"
  }
]
```

**API ids [1] vs database ids [1]: identical.**

### Requester worker.omar sees only his own requests

```http
GET /api/requests?status=all
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
x-total-count: 6
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "_note": "array of 6 items, first 2 shown",
  "items": [
    {
      "id": 1,
      "location": "North Field A",
      "asset_type": "irrigation_pump",
      "crop": "Tomato",
      "growth_stage": "flowering",
      "urgency": "high",
      "description": "Main irrigation pump stopped and makes a grinding noise. Tomato beds are drying out.",
      "priority_score": 9,
      "priority_level": "critical",
      "status": "in_progress",
      "requester_id": 4,
      "assignee_id": 2,
      "resolution_note": null,
      "created_at": "2026-12-17T17:34:50.393Z",
      "updated_at": "2026-12-17T18:34:50.393Z",
      "deadline_at": "2026-12-17T21:34:50.393Z",
      "resolved_at": null,
      "requester_name": "Omar Khaled",
      "assignee_name": "Tarek Hassan",
      "overdue": true
    },
    {
      "id": 2,
      "location": "Greenhouse 2",
      "asset_type": "soil_sensor",
      "crop": "Cucumber",
      "growth_stage": "flowering",
      "urgency": "high",
      "description": "Soil moisture sensor reports 0% even right after watering; readings look frozen.",
      "priority_score": 8,
      "priority_level": "critical",
      "status": "new",
      "requester_id": 4,
      "assignee_id": null,
      "resolution_note": null,
      "created_at": "2026-12-17T21:34:50.393Z",
      "updated_at": "2026-12-17T21:34:50.393Z",
      "deadline_at": "2026-12-18T01:34:50.393Z",
      "resolved_at": null,
      "requester_name": "Omar Khaled",
      "assignee_name": null,
      "overdue": false
    }
  ]
}
```

### Inspect one request with its status timeline

```http
GET /api/requests/1
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 1,
  "location": "North Field A",
  "asset_type": "irrigation_pump",
  "crop": "Tomato",
  "growth_stage": "flowering",
  "urgency": "high",
  "description": "Main irrigation pump stopped and makes a grinding noise. Tomato beds are drying out.",
  "priority_score": 9,
  "priority_level": "critical",
  "status": "in_progress",
  "requester_id": 4,
  "assignee_id": 2,
  "resolution_note": null,
  "created_at": "2026-12-17T17:34:50.393Z",
  "updated_at": "2026-12-17T18:34:50.393Z",
  "deadline_at": "2026-12-17T21:34:50.393Z",
  "resolved_at": null,
  "requester_name": "Omar Khaled",
  "assignee_name": "Tarek Hassan",
  "overdue": true,
  "history": [
    {
      "id": 1,
      "from_status": null,
      "to_status": "new",
      "note": "Request reported",
      "changed_at": "2026-12-17T17:34:50.393Z",
      "changed_by_name": "Omar Khaled"
    },
    {
      "id": 2,
      "from_status": "new",
      "to_status": "assigned",
      "note": "Assigned to Tarek Hassan",
      "changed_at": "2026-12-17T18:04:50.393Z",
      "changed_by_name": "Mona Adel"
    },
    {
      "id": 3,
      "from_status": "assigned",
      "to_status": "in_progress",
      "note": null,
      "changed_at": "2026-12-17T18:34:50.393Z",
      "changed_by_name": "Tarek Hassan"
    }
  ]
}
```

### Unknown id -> 404

```http
GET /api/requests/9999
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

### Requester opens someone else's request -> 403

```http
GET /api/requests/3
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

### No session -> 401

```http
GET /api/requests
```

**Response: 401 Unauthorized**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "You must be logged in."
}
```

### Invalid filter value -> 400

```http
GET /api/requests?status=bogus
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Invalid filter.",
  "details": [
    {
      "field": "status",
      "message": "status must be open, all or one of: new, assigned, in_progress, resolved, closed."
    }
  ]
}
```

### Summary panel numbers

```http
GET /api/summary
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "total": 12,
  "open": 10,
  "critical": 4,
  "overdue": 5,
  "byStatus": {
    "in_progress": 2,
    "new": 5,
    "assigned": 3,
    "resolved": 1,
    "closed": 1
  }
}
```
