# J2 Create / submit — HTTP, data and persistence evidence

Captured by `npm run evidence:http` on 2026-12-17T23:48:46.580Z against the real server process (http://localhost:3456, pid 27652) and a freshly seeded SQLite file.

User: worker.nour (requester) reports a broken pump at flowering stage.

### Valid report -> 201 Created (priority computed by the server)

```http
POST /api/requests
Content-Type: application/json

{"location":"North Field D","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"Second pump in North Field D is leaking oil and losing pressure."}
```

**Response: 201 Created**

```
content-type: application/json; charset=utf-8
location: /api/requests/13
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
  "status": "new",
  "requester_id": 5,
  "assignee_id": null,
  "resolution_note": null,
  "created_at": "2026-12-17T23:48:46.580Z",
  "updated_at": "2026-12-17T23:48:46.580Z",
  "deadline_at": "2026-12-18T03:48:46.580Z",
  "resolved_at": null,
  "requester_name": "Nour Ibrahim",
  "assignee_name": null,
  "overdue": false,
  "deadline_hours": 4
}
```

### Stored row and first history entry (direct SQLite query)

```sql
SELECT id, location, asset_type, growth_stage, urgency, priority_score, priority_level, status, requester_id, created_at, deadline_at FROM requests WHERE id = ?
```

```json
[
  {
    "id": 13,
    "location": "North Field D",
    "asset_type": "irrigation_pump",
    "growth_stage": "flowering",
    "urgency": "high",
    "priority_score": 9,
    "priority_level": "critical",
    "status": "new",
    "requester_id": 5,
    "created_at": "2026-12-17T23:48:46.580Z",
    "deadline_at": "2026-12-18T03:48:46.580Z"
  }
]
```

### History (direct SQLite query)

```sql
SELECT request_id, from_status, to_status, changed_by, note, changed_at FROM status_history WHERE request_id = ?
```

```json
[
  {
    "request_id": 13,
    "from_status": null,
    "to_status": "new",
    "changed_by": 5,
    "note": "Request reported",
    "changed_at": "2026-12-17T23:48:46.580Z"
  }
]
```

### Persistence across a restart

Server process 27652 was stopped (kill) and a new process was started on the same database file.

New server process pid: 13624

### GET the same request #13 after the restart

```http
GET /api/requests/13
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
  "status": "new",
  "requester_id": 5,
  "assignee_id": null,
  "resolution_note": null,
  "created_at": "2026-12-17T23:48:46.580Z",
  "updated_at": "2026-12-17T23:48:46.580Z",
  "deadline_at": "2026-12-18T03:48:46.580Z",
  "resolved_at": null,
  "requester_name": "Nour Ibrahim",
  "assignee_name": null,
  "overdue": false,
  "history": [
    {
      "id": 27,
      "from_status": null,
      "to_status": "new",
      "note": "Request reported",
      "changed_at": "2026-12-17T23:48:46.580Z",
      "changed_by_name": "Nour Ibrahim"
    }
  ]
}
```
