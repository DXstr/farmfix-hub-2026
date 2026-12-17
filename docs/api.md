# API reference

All routes are under `/api`, accept and return JSON, and use the session cookie `ffh_session`
(`HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`). Error bodies always look like:

```json
{ "error": "Validation failed.", "details": [ { "field": "description", "message": "Description must be 15-500 characters (after trimming spaces)." } ] }
```

Real captured requests and responses: `evidence/http/`.

## Authentication

### `POST /api/login`
Body `{ "username": "manager", "password": "FarmFix2026!" }`
- **200** `{ "user": { "id", "username", "display_name", "role" } }` + `Set-Cookie`
- **400** username or password missing · **401** wrong credentials (same message for an unknown user) · **429** more than 10 failed attempts from this IP in 15 minutes

### `POST /api/logout` → **204** (deletes the session row, clears the cookie) · **401**
### `GET /api/me` → **200** `{user}` · **401**
### `GET /api/technicians` → **200** `[{id, display_name}]` · **401** · **403** (manager only)

## Requests

A request object:

```json
{
  "id": 13, "location": "North Field D", "asset_type": "irrigation_pump", "crop": "Tomato",
  "growth_stage": "flowering", "urgency": "high", "description": "…",
  "priority_score": 9, "priority_level": "critical", "status": "new",
  "requester_id": 5, "requester_name": "Nour Ibrahim", "assignee_id": null, "assignee_name": null,
  "resolution_note": null, "created_at": "2026-12-18T09:00:00.000Z", "updated_at": "…",
  "deadline_at": "2026-12-18T13:00:00.000Z", "resolved_at": null, "overdue": false
}
```

`overdue` is **derived** on every read: `status` is not resolved/closed **and** `deadline_at < now`.

### `GET /api/requests` (J1)
Query parameters (all optional):

| Param | Values | Default |
|---|---|---|
| `q` | text ≤ 100 chars; matches description, location, crop, asset type (LIKE, wildcards escaped) or an id (`4` / `#4`) | — |
| `status` | `open` (= not resolved/closed), `all`, `new`, `assigned`, `in_progress`, `resolved`, `closed` | all |
| `priority` | `critical`, `high`, `normal`, `low`, `all` | all |
| `asset_type` | `irrigation_pump`, `valve`, `soil_sensor`, `weather_sensor`, `gateway`, `machinery`, `other`, `all` | all |
| `sort` | `priority` (score desc, then deadline), `deadline` (soonest first), `newest` | `priority` |

- **200** JSON array of requests visible to the user. Header `X-Total-Count` = how many requests the user may see before filtering (used for “5 of 24”).
- **400** invalid parameter value · **401** no session.

The front end sends `status=open` by default.

### `GET /api/requests/:id` (J1)
- **200** request + `history: [{id, from_status, to_status, note, changed_at, changed_by_name}]`
- **401** · **403** exists but not visible to this user · **404** unknown or non-numeric id

### `POST /api/requests` (J2)
Body: `location` (2–60), `asset_type`, `crop` (2–40), `growth_stage`, `urgency`, `description` (15–500). Text is trimmed before checks.
Any other field (`priority_score`, `priority_level`, `status`, `requester_id`, …) is **ignored**.
- **201** saved request + `deadline_hours` + `Location: /api/requests/:id`
- **400** `details[]` lists every invalid field, or the JSON is malformed · **401** · **409** an open request already exists for the same asset type in the same location (case-insensitive) · **413** body > 10 kB

### `PATCH /api/requests/:id/assign` (J3, manager)
Body `{ "technician_id": 3 }`
- **200** updated request + history; status becomes `assigned`
- **400** not a technician id · **401** · **403** not a manager · **404** · **409** request is `in_progress`, `resolved` or `closed`

### `PATCH /api/requests/:id/status` (J3)
Body `{ "status": "in_progress" | "resolved" | "closed" | "assigned", "note": "…" }`

| Who | Allowed transitions |
|---|---|
| assigned technician | `assigned → in_progress`, `in_progress → resolved` (note 5–500 chars **required**) |
| manager | `resolved → closed`, `resolved → assigned` (reopen), `closed → assigned` (reopen) |

- **200** updated request + history
- **400** unknown status value, missing/short resolution note, note > 500 · **401** · **403** wrong role, not the assigned technician, or a requester · **404** · **409** transition not allowed from the current status (e.g. `assigned → resolved`)

### `DELETE /api/requests/:id`
- **204** the requester who reported it withdraws it while it is `new` (history rows are deleted by `ON DELETE CASCADE`)
- **401** · **403** not the requester who reported it (managers included) · **404** · **409** status is not `new`

### `GET /api/summary`
- **200** `{ total, open, critical, overdue, byStatus: {new, assigned, …} }`, computed from the stored rows visible to the user · **401**

## Differences from the proposal's contract (deliberate, documented)

| Item | Proposal | Implementation | Reason |
|---|---|---|---|
| `GET /api/requests` errors | 401 | 400, 401 | Invalid filter values are rejected with a clear message instead of being silently ignored. |
| `PATCH …/assign` errors | 400, 403, 404 | + 409 | Re-assigning an in-progress/resolved/closed request would break the workflow. |
| `PATCH …/status` errors | 400, 403, 409 | + 404 | An unknown id is reported as such. |
| Login errors | 400, 401 | + 429 | Rate limiting was a planned control. |
| Tampered priority | the proposal text says both "ignored" and "returns 400" | ignored (score always recomputed) | Matches the proposal's validation-rule section; tested in `api.journeys.test.js`. |
| Extra routes | — | `/api/logout`, `/api/me`, `/api/technicians` | Needed for logout, keeping the session after a reload, and the assign drop-down. |
| Valve criticality | not listed | 1 point (same as "other") | The proposal formula names pump 3, sensor/gateway 2, machinery 2, other 1. |
