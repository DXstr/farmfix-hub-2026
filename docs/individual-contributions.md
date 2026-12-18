# Individual contributions

The course rules require every student to explain their own work and a complete cross-layer journey.
This table is copied into section 15 of the report.

| Member | Student ID | Main responsibilities | Main files | Journey they explain end-to-end |
|---|---|---|---|---|
| Haneen Sherif Shawky | 233813 | **Front end:** page structure, responsive CSS (cards on phones, table on desktop) and accessibility (labels, keyboard use, focus, live regions). **Front-end JavaScript:** explicit state object, rendering of the board, detail panel and timeline, event handling for filters and forms, and the API calls. **Documentation:** README, final report, slides and demo script. | `src/public/index.html`, `src/public/css/styles.css`, `src/public/js/state.js`, `render.js`, `main.js`, `api.js`, `README.md`, `report/`, `presentation/`, `docs/demo-script.md` | **J1 Browse / discover**: filter or search input → `state.filters` → `GET /api/requests?...` → role-scoped SQL query → JSON → `setState` → board, counter and detail rendered |
| Ayman Mostafa Negm | 237701 | **Server API:** Express routes for J1, J2, J3 and delete, server-side validation, the forward-only status workflow (400/403/404/409) and the Crop-Risk Priority Score. **Database:** schema with constraints, seed data and all SQL queries (parameterized, role-based visibility, transactions). | `src/server/app.js`, `routes/requests.js`, `validation.js`, `priority.js`, `repository.js`, `db.js`, `db/schema.sql`, `db/seed.js` | **J3 Review / update**: manager assigns → `PATCH /assign`; assigned technician → `PATCH /status` (in progress → resolved with note); role and workflow checks; UPDATE + history row in one transaction → updated card, timeline and counters |

**Shared by both members**

- **Security:** session login with bcrypt and secure cookie flags, server-side role checks, rate limiting, helmet headers, and the security tests (SQL injection, XSS, access control). Main files: `src/server/auth.js`, `src/server/routes/auth.js`, `tests/security.test.js`, `docs/security.md`.
- **Testing and evidence:** each member tested their own part. Together they did the journey tests, the evidence scripts (HTTP, screenshots, compatibility, accessibility), the diagnosis case and the defect log. Main files: `tests/`, `scripts/`, `evidence/`, `docs/testing.md`, `docs/diagnosis-overdue-too-early.md`, `docs/defect-log.md`.
- **J2 Create / submit:** both members can explain it: Haneen the form and the response handling, Ayman the validation, priority calculation and storage.
