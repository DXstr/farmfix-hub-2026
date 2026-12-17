# J3 Review / update — HTTP, access-rule and stored-data evidence

Captured by `npm run evidence:http` on 2026-12-17T23:34:52.174Z against the real server process (http://localhost:3456, pid 10460) and a freshly seeded SQLite file.

Request #13: manager assigns tech.salma; she starts and resolves it; manager closes it.

### BEFORE: stored row (direct SQLite query)

```sql
SELECT id, status, assignee_id, resolution_note, resolved_at FROM requests WHERE id = ?
```

```json
[
  {
    "id": 13,
    "status": "new",
    "assignee_id": null,
    "resolution_note": null,
    "resolved_at": null
  }
]
```

### Manager assigns tech.salma (id 3) -> 200

```http
PATCH /api/requests/13/assign
Content-Type: application/json

{"technician_id":3}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 13,
  "location": "North Field D",
  "asset_type": "irrigation_pump",
  "crop": "Tomato",
  "growth_stage": "flowering",
  "urgency": "high",
  "description": "Second pump in North Field D is leaking oil and losing pressure.",
  "priority_score": 9,
  "priority_level": "critical",
  "status": "assigned",
  "requester_id": 5,
  "assignee_id": 3,
  "resolution_note": null,
  "created_at": "2026-12-17T23:34:51.576Z",
  "updated_at": "2026-12-17T23:34:52.510Z",
  "deadline_at": "2026-12-18T03:34:51.576Z",
  "resolved_at": null,
  "requester_name": "Nour Ibrahim",
  "assignee_name": "Salma Fathy",
  "overdue": false,
  "history": [
    {
      "id": 27,
      "from_status": null,
      "to_status": "new",
      "note": "Request reported",
      "changed_at": "2026-12-17T23:34:51.576Z",
      "changed_by_name": "Nour Ibrahim"
    },
    {
      "id": 29,
      "from_status": "new",
      "to_status": "assigned",
      "note": "Assigned to Salma Fathy",
      "changed_at": "2026-12-17T23:34:52.510Z",
      "changed_by_name": "Mona Adel"
    }
  ]
}
```

### Illegal jump assigned -> resolved -> 409

```http
PATCH /api/requests/13/status
Content-Type: application/json

{"status":"resolved","note":"skip"}
```

**Response: 409 Conflict**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Illegal status change: assigned -> resolved. Statuses move forward one step at a time."
}
```

### Assigned technician starts work -> 200

```http
PATCH /api/requests/13/status
Content-Type: application/json

{"status":"in_progress"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 13,
  "location": "North Field D",
  "asset_type": "irrigation_pump",
  "crop": "Tomato",
  "growth_stage": "flowering",
  "urgency": "high",
  "description": "Second pump in North Field D is leaking oil and losing pressure.",
  "priority_score": 9,
  "priority_level": "critical",
  "status": "in_progress",
  "requester_id": 5,
  "assignee_id": 3,
  "resolution_note": null,
  "created_at": "2026-12-17T23:34:51.576Z",
  "updated_at": "2026-12-17T23:34:52.517Z",
  "deadline_at": "2026-12-18T03:34:51.576Z",
  "resolved_at": null,
  "requester_name": "Nour Ibrahim",
  "assignee_name": "Salma Fathy",
  "overdue": false,
  "history": [
    {
      "id": 27,
      "from_status": null,
      "to_status": "new",
      "note": "Request reported",
      "changed_at": "2026-12-17T23:34:51.576Z",
      "changed_by_name": "Nour Ibrahim"
    },
    {
      "id": 29,
      "from_status": "new",
      "to_status": "assigned",
      "note": "Assigned to Salma Fathy",
      "changed_at": "2026-12-17T23:34:52.510Z",
      "changed_by_name": "Mona Adel"
    },
    {
      "id": 30,
      "from_status": "assigned",
      "to_status": "in_progress",
      "note": null,
      "changed_at": "2026-12-17T23:34:52.517Z",
      "changed_by_name": "Salma Fathy"
    }
  ]
}
```

### Resolve without a note -> 400

```http
PATCH /api/requests/13/status
Content-Type: application/json

{"status":"resolved"}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "note",
      "message": "A resolution note of 5-500 characters is required to resolve a request."
    }
  ]
}
```

### Resolve with note -> 200

```http
PATCH /api/requests/13/status
Content-Type: application/json

{"status":"resolved","note":"Replaced pump shaft seal and refilled oil."}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 13,
  "location": "North Field D",
  "asset_type": "irrigation_pump",
  "crop": "Tomato",
  "growth_stage": "flowering",
  "urgency": "high",
  "description": "Second pump in North Field D is leaking oil and losing pressure.",
  "priority_score": 9,
  "priority_level": "critical",
  "status": "resolved",
  "requester_id": 5,
  "assignee_id": 3,
  "resolution_note": "Replaced pump shaft seal and refilled oil.",
  "created_at": "2026-12-17T23:34:51.576Z",
  "updated_at": "2026-12-17T23:34:52.520Z",
  "deadline_at": "2026-12-18T03:34:51.576Z",
  "resolved_at": "2026-12-17T23:34:52.520Z",
  "requester_name": "Nour Ibrahim",
  "assignee_name": "Salma Fathy",
  "overdue": false,
  "history": [
    {
      "id": 27,
      "from_status": null,
      "to_status": "new",
      "note": "Request reported",
      "changed_at": "2026-12-17T23:34:51.576Z",
      "changed_by_name": "Nour Ibrahim"
    },
    {
      "id": 29,
      "from_status": "new",
      "to_status": "assigned",
      "note": "Assigned to Salma Fathy",
      "changed_at": "2026-12-17T23:34:52.510Z",
      "changed_by_name": "Mona Adel"
    },
    {
      "id": 30,
      "from_status": "assigned",
      "to_status": "in_progress",
      "note": null,
      "changed_at": "2026-12-17T23:34:52.517Z",
      "changed_by_name": "Salma Fathy"
    },
    {
      "id": 31,
      "from_status": "in_progress",
      "to_status": "resolved",
      "note": "Replaced pump shaft seal and refilled oil.",
      "changed_at": "2026-12-17T23:34:52.520Z",
      "changed_by_name": "Salma Fathy"
    }
  ]
}
```

### Manager closes -> 200

```http
PATCH /api/requests/13/status
Content-Type: application/json

{"status":"closed"}
```

**Response: 200 OK**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 13,
  "location": "North Field D",
  "asset_type": "irrigation_pump",
  "crop": "Tomato",
  "growth_stage": "flowering",
  "urgency": "high",
  "description": "Second pump in North Field D is leaking oil and losing pressure.",
  "priority_score": 9,
  "priority_level": "critical",
  "status": "closed",
  "requester_id": 5,
  "assignee_id": 3,
  "resolution_note": "Replaced pump shaft seal and refilled oil.",
  "created_at": "2026-12-17T23:34:51.576Z",
  "updated_at": "2026-12-17T23:34:52.522Z",
  "deadline_at": "2026-12-18T03:34:51.576Z",
  "resolved_at": "2026-12-17T23:34:52.520Z",
  "requester_name": "Nour Ibrahim",
  "assignee_name": "Salma Fathy",
  "overdue": false,
  "history": [
    {
      "id": 27,
      "from_status": null,
      "to_status": "new",
      "note": "Request reported",
      "changed_at": "2026-12-17T23:34:51.576Z",
      "changed_by_name": "Nour Ibrahim"
    },
    {
      "id": 29,
      "from_status": "new",
      "to_status": "assigned",
      "note": "Assigned to Salma Fathy",
      "changed_at": "2026-12-17T23:34:52.510Z",
      "changed_by_name": "Mona Adel"
    },
    {
      "id": 30,
      "from_status": "assigned",
      "to_status": "in_progress",
      "note": null,
      "changed_at": "2026-12-17T23:34:52.517Z",
      "changed_by_name": "Salma Fathy"
    },
    {
      "id": 31,
      "from_status": "in_progress",
      "to_status": "resolved",
      "note": "Replaced pump shaft seal and refilled oil.",
      "changed_at": "2026-12-17T23:34:52.520Z",
      "changed_by_name": "Salma Fathy"
    },
    {
      "id": 32,
      "from_status": "resolved",
      "to_status": "closed",
      "note": null,
      "changed_at": "2026-12-17T23:34:52.522Z",
      "changed_by_name": "Mona Adel"
    }
  ]
}
```

### AFTER: stored row (direct SQLite query)

```sql
SELECT id, status, assignee_id, resolution_note, resolved_at FROM requests WHERE id = ?
```

```json
[
  {
    "id": 13,
    "status": "closed",
    "assignee_id": 3,
    "resolution_note": "Replaced pump shaft seal and refilled oil.",
    "resolved_at": "2026-12-17T23:34:52.520Z"
  }
]
```

### AFTER: status history (direct SQLite query)

```sql
SELECT from_status, to_status, changed_by, note, changed_at FROM status_history WHERE request_id = ? ORDER BY id
```

```json
[
  {
    "from_status": null,
    "to_status": "new",
    "changed_by": 5,
    "note": "Request reported",
    "changed_at": "2026-12-17T23:34:51.576Z"
  },
  {
    "from_status": "new",
    "to_status": "assigned",
    "changed_by": 1,
    "note": "Assigned to Salma Fathy",
    "changed_at": "2026-12-17T23:34:52.510Z"
  },
  {
    "from_status": "assigned",
    "to_status": "in_progress",
    "changed_by": 3,
    "note": null,
    "changed_at": "2026-12-17T23:34:52.517Z"
  },
  {
    "from_status": "in_progress",
    "to_status": "resolved",
    "changed_by": 3,
    "note": "Replaced pump shaft seal and refilled oil.",
    "changed_at": "2026-12-17T23:34:52.520Z"
  },
  {
    "from_status": "resolved",
    "to_status": "closed",
    "changed_by": 1,
    "note": null,
    "changed_at": "2026-12-17T23:34:52.522Z"
  }
]
```
