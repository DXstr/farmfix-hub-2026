# Data model and persistence

Database: one SQLite file (default `data/farmfix.db`, change with `DB_PATH`). Schema: [`db/schema.sql`](../db/schema.sql).
`src/server/db.js` applies the schema on every start (`CREATE TABLE IF NOT EXISTS`), turns on `foreign_keys` and WAL journaling.

```mermaid
erDiagram
  users ||--o{ requests : "reports (requester_id)"
  users ||--o{ requests : "is assigned (assignee_id)"
  requests ||--o{ status_history : "has (ON DELETE CASCADE)"
  users ||--o{ status_history : "changed_by"
  users ||--o{ sessions : "has"
  users { int id PK; text username UK; text display_name; text role; text password_hash }
  requests { int id PK; text location; text asset_type; text crop; text growth_stage; text urgency; text description; int priority_score; text priority_level; text status; int requester_id FK; int assignee_id FK; text resolution_note; text created_at; text updated_at; text deadline_at; text resolved_at }
  status_history { int id PK; int request_id FK; text from_status; text to_status; int changed_by FK; text note; text changed_at }
  sessions { text token_hash PK; int user_id FK; text expires_at }
```

## Integrity rules enforced by the database itself (second line of defence)

- `CHECK` constraints on `role`, `asset_type`, `growth_stage`, `urgency`, `priority_level`, `status`, and `priority_score BETWEEN 3 AND 9`.
- `NOT NULL` on all required columns, `UNIQUE(username)`.
- Foreign keys; deleting a request cascades to its history.
- Indexes on `status`, `assignee_id`, `requester_id` (the columns used for filtering and role visibility).

## CRUD mapping

| Operation | Route | SQL |
|---|---|---|
| Create | `POST /api/requests` | `INSERT INTO requests` + `INSERT INTO status_history` (one transaction) |
| Read | `GET /api/requests`, `GET /api/requests/:id`, `GET /api/summary` | `SELECT … JOIN users …` |
| Update | `PATCH …/assign`, `PATCH …/status` | `UPDATE requests …` + `INSERT INTO status_history` (one transaction) |
| Delete | `DELETE /api/requests/:id` | `DELETE FROM requests` (history cascades) |

## Timestamps

All timestamps are ISO-8601 **UTC** strings with a trailing `Z`, produced by `Date.prototype.toISOString()`. Because they are
fixed-width UTC strings they also sort correctly as text, which is what `ORDER BY deadline_at` relies on. See
[`diagnosis-overdue-too-early.md`](diagnosis-overdue-too-early.md) for why this matters.

## Seed data

`npm run db:reset` runs [`db/seed.js`](../db/seed.js). It loads 5 users and 12 requests covering every status, priority level and
asset type, with history rows that match each status. The timestamps are relative to the moment you reset, so the board always
shows a realistic mix of fresh, due-soon and overdue work. Priorities in the seed come from the same `computePriority()` the API
uses. The seed is idempotent: it clears the tables first.

## Persistence proof

- Automated: `tests/api.journeys.test.js` → "J2: the record survives a restart" closes the DB connection, opens a new
  connection and a new app on the same file, logs in again and reads the record.
- Real process restart: `evidence/http/J2-create.md` → "Persistence across a restart" (server process killed and started again
  with a new PID; same record returned).
