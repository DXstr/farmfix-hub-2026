"""Builds report/FarmFix_Hub_Project_Report.docx from the official course template.

Usage:  python scripts/build_report.py
Keeps the template's page setup, fonts and heading look (bold, colour 1F4E79), replaces the placeholder text
and adds the sections the course rules require. All numbers quoted here come from evidence/ files.
"""
import copy
import json
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "course_materials" / "CSE5531-CSE362c_Project_Report_Template_2026 (1).docx"
OUT = ROOT / "report" / "FarmFix_Hub_Project_Report.docx"
BLUE = RGBColor(0x1F, 0x4E, 0x79)

doc = Document(str(TEMPLATE))
body = doc.element.body
for el in list(body):
    if el.tag != qn("w:sectPr"):
        body.remove(el)


# ---------------------------------------------------------------- helpers
def para(text="", bold=False, size=None, color=None, align=None, italic=False, space_after=None, keep_next=False):
    p = doc.add_paragraph()
    if align:
        p.alignment = align
    if text:
        add_runs(p, text, bold=bold, size=size, color=color, italic=italic)
    if space_after is not None:
        p.paragraph_format.space_after = Pt(space_after)
    if keep_next:
        p.paragraph_format.keep_with_next = True
    return p


def add_runs(p, text, bold=False, size=None, color=None, italic=False):
    """Supports **bold** and `code` inline markup."""
    for part in re.split(r"(\*\*[^*]+\*\*|`[^`]+`)", text):
        if not part:
            continue
        if part.startswith("**"):
            r = p.add_run(part[2:-2]); r.bold = True
        elif part.startswith("`"):
            r = p.add_run(part[1:-1]); r.font.name = "Consolas"; r.font.size = Pt(9.5)
        else:
            r = p.add_run(part); r.bold = bold or None
        if italic:
            r.italic = True
        if size and not part.startswith("`"):
            r.font.size = Pt(size)
        if color is not None:
            r.font.color.rgb = color
    return p


def heading(text):
    """Same look as the template's section headings: bold, 12 pt, colour 1F4E79."""
    p = para(text, bold=True, size=12, color=BLUE, keep_next=True)
    p.paragraph_format.space_before = Pt(10)
    return p


def subheading(text):
    p = para(text, bold=True, size=10.5, color=BLUE, keep_next=True, space_after=4)
    return p


def bullet(text, level=0):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.25 + 0.25 * level)
    p.paragraph_format.first_line_indent = Inches(-0.18)
    p.paragraph_format.space_after = Pt(3)
    add_runs(p, ("•  " if level == 0 else "–  ") + text)
    return p


def set_cell_border(cell):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for edge in ("top", "left", "bottom", "right"):
        e = OxmlElement(f"w:{edge}")
        e.set(qn("w:val"), "single"); e.set(qn("w:sz"), "4"); e.set(qn("w:color"), "A6B5A8")
        borders.append(e)
    tcPr.append(borders)


def shade(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), hex_color)
    tcPr.append(shd)


def table(headers, rows, widths=None, size=9):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ""
        add_runs(c.paragraphs[0], h, bold=True, size=size)
        shade(c, "DCE6F0")
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            add_runs(cells[i].paragraphs[0], str(v), size=size)
    for r in t.rows:
        for i, c in enumerate(r.cells):
            set_cell_border(c)
            for p in c.paragraphs:
                p.paragraph_format.space_after = Pt(1)
            if widths:
                c.width = Inches(widths[i])
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t


fig_no = [0]


def figure(path, caption, width=6.4):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(path), width=Inches(width))
    p.paragraph_format.keep_with_next = True
    fig_no[0] += 1
    para(f"Figure {fig_no[0]}. {caption}", italic=True, size=9, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8)


def code(text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.space_after = Pt(4)
    for i, line in enumerate(text.strip("\n").split("\n")):
        r = p.add_run(line); r.font.name = "Consolas"; r.font.size = Pt(9)
        if i < len(text.strip("\n").split("\n")) - 1:
            r.add_break()


# ---------------------------------------------------------------- facts from evidence
def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")

test_txt = read("evidence/quality/test-results.txt")
m = re.search(r"tests (\d+).*?pass (\d+).*?fail (\d+)", test_txt, re.S)
TESTS, PASS, FAIL = m.groups()
http_summary = read("evidence/http/SUMMARY.md")
HTTP_LINE = re.search(r"(\d+ of \d+ checks passed)", http_summary).group(1)
COMPAT_LINE = re.search(r"(\d+ of \d+ runs passed)", read("evidence/quality/compatibility.md")).group(1)
axe = json.loads(read("evidence/quality/accessibility-axe.json"))
AXE_V = len(axe["board"]["violations"]) + len(axe["reportDialog"]["violations"])
D1 = re.findall(r"\| (Before|After) \| [^|]+\| (\d+)px", read("evidence/diagnosis/D1-layout-measurements.md"))
TAG = sys.argv[1] if len(sys.argv) > 1 else "v1.1"

# ---------------------------------------------------------------- title block (template layout)
para("Project Report", bold=True, size=20, color=BLUE, align=WD_ALIGN_PARAGRAPH.CENTER)
para("FarmFix Hub — Smart-Farm Service Desk ranked by Crop Risk", bold=True, size=14, align=WD_ALIGN_PARAGRAPH.CENTER)
para("Haneen Sherif Shawky, 233813, Haneen.sherif@msa.edu.eg", align=WD_ALIGN_PARAGRAPH.CENTER)
para("Ayman Mostafa Negm, 237701, ayman.mostafa1@msa.edu.eg", align=WD_ALIGN_PARAGRAPH.CENTER)
para("CSE5531/CSE362c | Web Design Concepts | Dr. Ahmed Ayoub", bold=True, size=11, align=WD_ALIGN_PARAGRAPH.CENTER)
para("Department of Computer Systems Engineering, MSA University", align=WD_ALIGN_PARAGRAPH.CENTER)
para("Fall 2026", align=WD_ALIGN_PARAGRAPH.CENTER)
para(f"Submitted version: git tag {TAG} (commit hash recorded in the repository and in submission/SUBMISSION_CHECKLIST.md)",
     italic=True, size=9, align=WD_ALIGN_PARAGRAPH.CENTER)
para()

# ---------------------------------------------------------------- 1
heading("1. Executive Summary")
para("FarmFix Hub is a small, integrated ServiceHub web application for maintenance requests on smart-farm equipment "
     "(irrigation pumps, valves, soil and weather sensors, gateways and machinery). Farm workers report a fault through a "
     "labelled form; the server validates it and computes a **Crop-Risk Priority Score** from the fault urgency, how critical the "
     "asset is and the crop's growth stage. The score sets a repair deadline and an automatic Overdue flag, so the farm manager's "
     "board always shows the most important work first. The manager assigns a technician, and only that technician can move the "
     "request forward until it is resolved and closed, with a full status history.")
para("The application implements the three required journeys end-to-end: **J1** browse, search, filter and inspect; **J2** create "
     "a request with server-side validation and persistence; **J3** an authorized update through a forward-only status workflow. "
     "It also supports withdrawing a new request, which completes CRUD. It is built with semantic HTML, responsive CSS and modular vanilla "
     "JavaScript on the front end, Node.js/Express on the server and a SQLite file database, so all data survives a restart.")
para(f"Quality is shown with reproducible evidence rather than screenshots alone: **{PASS} of {TESTS} automated tests pass** "
     f"(positive, negative, business-rule and security tests), **{HTTP_LINE}** against the real server process "
     f"(including a process restart), **{COMPAT_LINE}** in Chrome and Edge at five widths, and the automated accessibility scan "
     f"reports **{AXE_V} violations**. The report also documents a diagnosis case in which the first evidence was not enough "
     "to find the root cause, plus the defects found and fixed during development.")

# ---------------------------------------------------------------- 2
heading("2. Introduction")
para("Smart farming uses connected equipment such as drip irrigation, soil-moisture probes, weather stations and LoRa/Wi-Fi gateways "
     "to save water and protect yields. The equipment only helps when it works: a stopped pump or a frozen sensor during a sensitive "
     "growth stage can damage a whole crop within hours. On many farms, faults are still reported by phone calls or chat messages. "
     "Reports get lost, nobody knows which one is urgent, and a minor issue may be fixed while a pump at flowering stage waits.")
para("FarmFix Hub addresses this coordination problem. It gives farm workers, technicians and the farm manager **one place** to "
     "report a fault, rank it automatically by crop risk, assign it, and track it to resolution with a complete history. Its distinctive "
     "idea is that urgency is not decided by who complains loudest. The server computes it from agronomic context, and the same pump "
     "failure ranks higher at flowering than at seedling stage.")
para("The project follows the course's ServiceHub brief and milestones M0–M5. The domain is the approved example domain "
     "\"maintenance requests\", applied to agriculture to fit the course's Smart Farming theme.")

# ---------------------------------------------------------------- 3
heading("3. Project Scope and Requirements")
subheading("3.1 Users and roles")
table(["Role", "Who", "Sees", "Can do"], [
    ["Requester", "farm worker", "requests they reported", "report a problem; withdraw own request while New"],
    ["Technician", "repair staff", "requests assigned to them", "start work, resolve with a note (own assignments only)"],
    ["Manager", "farm manager", "all requests", "assign / reassign, close, reopen"],
], widths=[1.0, 1.0, 1.7, 2.6])
subheading("3.2 Included scope")
for b in [
    "Login with three roles using seeded accounts and bcrypt-hashed passwords; session cookie; logout.",
    "Request board: keyword search, filters (status, priority, asset type), three sort orders, detail view with a status timeline.",
    "Report-a-problem form with server-side validation, server-computed priority score, level and repair deadline.",
    "Manager assigns a technician; the assigned technician moves the request through a controlled workflow and adds a resolution note.",
    "Requester withdraws (deletes) their own request while it is still New, which completes CRUD.",
    "Summary panel (open, critical, overdue, total) derived from stored data.",
    "SQLite database with schema and seed data; automated positive, negative, business-rule and security tests.",
]:
    bullet(b)
subheading("3.3 Excluded scope (by design)")
for b in ["Real IoT sensor integration or live telemetry.", "SMS, e-mail or push notifications; maps/GPS; photo uploads.",
          "Payments, spare-parts inventory, multi-farm accounts, native mobile app.", "Cloud hosting and AI features: the app runs locally with tested setup instructions."]:
    bullet(b)

# ---------------------------------------------------------------- 4
heading("4. User Journeys")
table(["Journey", "User and action", "Server / data behaviour", "Visible result"], [
    ["J1 Browse / discover", "Any role opens the board, types \"pump\", filters Critical, sorts, clicks a request",
     "GET /api/requests?status=open&priority=critical&q=pump → 200 JSON array, scoped by role; GET /api/requests/:id → 200 with history (403/404 otherwise)",
     "Board refreshes without reload; \"1 of 12 requests\"; priority badges; Overdue flag; empty state; cards on phones, table on desktop"],
    ["J2 Create / submit", "Requester fills location, asset, crop, growth stage, urgency, description",
     "POST /api/requests: session (401), validation (400 + field list), duplicate (409); priority computed; INSERT request + history in one transaction → 201 + Location",
     "\"Request #13 received — Priority: Critical (score 9), fix within 4 hours\"; field errors beside labelled inputs"],
    ["J3 Review / update", "Manager assigns; assigned technician starts and resolves; manager closes or reopens",
     "PATCH …/assign and …/status: role (403), workflow (409), note (400); UPDATE + history row in one transaction",
     "Badge and timeline update at once; counters change; Overdue clears on resolve"],
], widths=[1.0, 1.6, 2.3, 1.7], size=8.5)

# ---------------------------------------------------------------- 5
heading("5. Technology Choices and Key Decisions")
table(["Layer", "Technology", "Reason"], [
    ["Front end", "Semantic HTML5, responsive CSS (Grid/Flexbox, media queries), vanilla JavaScript ES modules (api, state, render, main)",
     "Shows the event → state → render cycle clearly; no build step; small app"],
    ["Server / API", "Node.js + Express 5, JSON REST, helmet, express-rate-limit", "Standard, small, well-documented; middleware fits auth/validation"],
    ["Data", "SQLite file via better-sqlite3 (schema.sql + seed.js)", "Real SQL with constraints and transactions; zero install; persists across restarts"],
    ["Security", "bcryptjs, random session tokens stored as SHA-256 hashes, helmet CSP", "Hashing without native compilation; revocable sessions that survive restarts"],
    ["Quality", "node:test + supertest; puppeteer-core + axe-core for browser evidence", "Built-in test runner; real browser checks without downloading a browser"],
], widths=[1.0, 2.9, 2.6], size=8.5)
for b in [
    "**Priority only on the server.** The browser can be tampered with, so any priority/status sent by the client is ignored and recomputed.",
    "**Overdue is derived on every read**, not stored, so it is always correct for the current time without a background job.",
    "**ISO-8601 UTC timestamps ending in Z**, so the deadline is the same instant in every time zone (see Section 12).",
    "**Sessions in SQLite.** A logout really revokes the session, and the session survives a server restart. Only the token hash is stored.",
    "**Workflow as data.** Allowed transitions per role are small lookup tables in routes/requests.js. Each refusal has its own status code (400/403/404/409).",
]:
    bullet(b)

# ---------------------------------------------------------------- 6
heading("6. System Design")
para("The system has three tiers that communicate through a small JSON REST API (Figure 1). The browser never talks to the "
     "database. Every rule that protects data (authentication, role checks, validation, priority, workflow) runs on the server.")
figure(ROOT / "docs/diagrams/architecture.png", "System architecture and module responsibilities.")
subheading("6.1 Front end: event → state → derived data → render")
para("All interface data lives in one explicit `state` object (state.js): user, filters, requests, totalVisible, summary, "
     "selectedId, selected, technicians, loading, error, flash. main.js handles events (filter input with a 250 ms debounce, "
     "row clicks, form submits). It calls api.js and stores results with `setState`, which notifies the subscribed `renderAll`. "
     "Derived values such as the counter \"1 of 12 requests\" and the action buttons allowed for the current user are pure functions "
     "of the state. render.js builds DOM nodes with `createElement`/`textContent` only, so stored text can never run as HTML. A "
     "sequence number ignores out-of-order responses when the user types quickly. The captured state before and after a filter change "
     "is in evidence/ui/state-before-after.json.")
para("The layout is mobile-first. Below 760 px each table row is shown as a card using CSS Grid and data-label captions. From "
     "760 px it is a real table with column headers, and from 1100 px the detail panel sits beside the board. Accessibility is "
     "built in: skip link, landmarks and headings, a label for every control, fieldset/legend for the urgency radios, errors linked "
     "with aria-describedby and aria-invalid, aria-live counter and messages, a native <dialog> for the form, visible focus and "
     "44 px touch targets.")
subheading("6.2 Server")
para("app.js builds the Express application: helmet security headers, a 10 kB JSON body limit, the routers, a JSON 404 for unknown "
     "API routes, static files and a controlled error handler (400 for malformed JSON, 413 for oversized bodies, 500 without a stack "
     "trace). It is separate from server.js so tests can create an app on a temporary database with an injected clock. "
     "repository.js contains all SQL as prepared statements with bound parameters, a role-based visibility clause, and transactions "
     "that write a change together with its history row.")
figure(ROOT / "docs/diagrams/journey.png", "A complete cross-layer journey (J2).")
subheading("6.3 Business rule: Crop-Risk Priority Score")
figure(ROOT / "docs/diagrams/priority.png", "Score tables, levels and repair deadlines (src/server/priority.js).", width=5.6)
para("Example: a high-urgency irrigation-pump failure at flowering scores 3 + 3 + 3 = 9 (Critical, fix within 4 h). The same "
     "failure at seedling stage scores 3 + 3 + 1 = 7 (High, 24 h). The proposal's formula does not name valves, so a valve scores 1, "
     "the same as \"other\".")
subheading("6.4 Status workflow (J3)")
figure(ROOT / "docs/diagrams/workflow.png", "Forward-only workflow and the status code for each refusal.")

# ---------------------------------------------------------------- 7
heading("7. API Contract and Server-Side Validation")
table(["Method and route", "Purpose", "Success", "Controlled errors"], [
    ["POST /api/login", "start a session", "200", "400, 401, 429"],
    ["POST /api/logout · GET /api/me", "end session · restore after reload", "204 · 200", "401"],
    ["GET /api/technicians", "assign drop-down (manager)", "200", "401, 403"],
    ["GET /api/requests", "search, filter, sort (J1)", "200", "400, 401"],
    ["GET /api/requests/:id", "one request + history (J1)", "200", "401, 403, 404"],
    ["POST /api/requests", "create (J2)", "201", "400, 401, 409, 413"],
    ["PATCH /api/requests/:id/assign", "manager assigns (J3)", "200", "400, 401, 403, 404, 409"],
    ["PATCH /api/requests/:id/status", "progress / resolve / close / reopen (J3)", "200", "400, 401, 403, 404, 409"],
    ["DELETE /api/requests/:id", "requester withdraws a New request", "204", "401, 403, 404, 409"],
    ["GET /api/summary", "open, critical, overdue counts", "200", "401"],
], widths=[2.1, 2.2, 0.8, 1.4], size=8.5)
para("**Validation rules for J2 (validation.js)**, all checked on the server before any data changes: the user must be "
     "logged in; location 2–60 and crop 2–40 characters; description 15–500 characters, measured **after trimming**; asset type, "
     "growth stage and urgency must come from fixed lists; there must be no open request for the same asset type in the same location "
     "(case-insensitive, 409). Only these whitelisted fields are read. A `priority_score`, `status` or `requester_id` sent by "
     "the browser is ignored. Every invalid field is reported in `details[]` so the form can show each message beside its input. "
     "The action forms deliberately use `novalidate`, so the browser does not block a request and the server stays the single "
     "source of truth (defect D2).")
para("**Access rule for J3:** only the manager may assign, close or reopen; only the technician assigned to the request may start "
     "or resolve it. The role and identity are read from the server-side session, never from the request body. Hiding a button "
     "in the UI is a convenience, not the protection: the API itself returns 403.")
para("Compared with the proposal, a few status codes were added: 400 for invalid filters, 409 when re-assigning a request that is "
     "already in progress, 404 for unknown ids, and 429 for rate limiting. Three helper routes were added (logout, me, technicians). "
     "These additions are listed in docs/api.md.")

# ---------------------------------------------------------------- 8
heading("8. Data Design and Persistence")
table(["Table", "Purpose", "Key constraints"], [
    ["users", "accounts and roles", "UNIQUE username; CHECK role; bcrypt password_hash"],
    ["requests", "maintenance requests", "CHECK on every enumerated column; priority_score BETWEEN 3 AND 9; FKs to users; indexes on status, assignee, requester"],
    ["status_history", "timeline of every change", "FK request_id ON DELETE CASCADE; changed_by FK"],
    ["sessions", "login sessions", "token_hash (SHA-256) primary key; expires_at"],
], widths=[1.1, 1.7, 3.7], size=8.5)
para("CRUD mapping: Create = POST (INSERT request + history), Read = GET list/detail/summary (SELECT with JOINs), Update = PATCH "
     "(UPDATE + history), Delete = DELETE (history cascades). The schema is applied idempotently at start-up, with foreign keys "
     "and WAL journaling enabled. `npm run db:reset` loads 5 users and 12 requests covering every status, level and asset type. "
     "The seed timestamps are relative to the reset time, and the seed uses the same priority function as the API.")
para("**Persistence was proven twice.** First, an automated test closes the database, opens a new connection and a new app on the "
     "same file, and reads the record. Second, the HTTP evidence script kills the real server process and starts a new one (new PID), "
     "then reads the same request (evidence/http/J2-create.md).")

# ---------------------------------------------------------------- 9
heading("9. Results and Discussion")
subheading("9.1 Functional results")
para("All three journeys work end-to-end in a real browser (Figures 5–7). After the manager filters \"pump\" + Critical, the board "
     "shows exactly the rows that a direct SQL query on the database returns (checked automatically). A valid report from a requester "
     "is stored with the server-computed score 9 and a 4-hour deadline. Invalid input shows field messages, and a duplicate is refused "
     "with 409. The assigned technician moves the request to Resolved with a note, the Overdue flag clears and the counters drop. The "
     "manager then closes it, and the timeline shows New → Assigned → In progress → Resolved → Closed.")
figure(ROOT / "evidence/ui/05-filter-pump-critical-1280.png", "J1 at 1280 px: search \"pump\" + priority Critical (1 of 12 requests).", width=5.6)
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
for img in ["report/img/mobile-board.png", "report/img/mobile-validation.png", "report/img/mobile-duplicate.png"]:  # top of the 375 px screenshots in evidence/ui
    p.add_run().add_picture(str(ROOT / img), height=Inches(3.9)); p.add_run("   ")
p.paragraph_format.keep_with_next = True
fig_no[0] += 1
para(f"Figure {fig_no[0]}. At 375 px: board as cards; J2 server validation errors (400); duplicate refused (409).", italic=True, size=9, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8)
figure(ROOT / "evidence/ui/14-technician-resolved-timeline-1280.png", "J3: the assigned technician resolved request #13; timeline and counters updated.", width=5.6)

subheading("9.2 Quality and security testing")
table(["Check", "Method", "Result (real output)"], [
    ["Automated tests", "node:test + supertest: 31 journey, 10 business-rule, 13 security tests", f"{PASS} of {TESTS} passed, {FAIL} failed"],
    ["Real-server HTTP checks", "scripts/capture-http-evidence.js, incl. DB cross-checks and a process restart", HTTP_LINE],
    ["Compatibility", "Chrome 158 and Edge 159 at 320/375/768/1280/1920 px, no horizontal scroll, no JS errors", COMPAT_LINE],
    ["Accessibility", "axe-core (WCAG 2 A/AA + best practice) on the board and the form with errors; keyboard-only walkthrough", f"{AXE_V} violations; logical tab order; Enter opens detail; Esc closes dialog"],
    ["Business rule", "all 84 score combinations, level boundaries, deadlines, overdue boundaries, time-zone independence", "all passed"],
    ["Regression", "checklist R1–R10 (docs/testing.md) re-run before tagging", "all passed"],
], widths=[1.3, 3.2, 2.0], size=8.5)
table(["Threat", "Control", "Verified by"], [
    ["Broken access control", "role/identity from server session; role and assignee checks; visibility clause in SQL", "403 tests with the row unchanged; evidence/security/access-control.md"],
    ["SQL injection", "parameterized statements; LIKE wildcards escaped; allow-listed filters", "' OR 1=1 -- returns no foreign rows; table intact"],
    ["XSS", "textContent rendering; CSP script-src 'self'", "payload stored as text; source scan finds no innerHTML"],
    ["Credential attacks / session theft", "bcrypt; same 401 for unknown user; 10 failed logins / 15 min → 429; HttpOnly SameSite=Strict cookie; hashed tokens; 8 h expiry", "hash, cookie-flag, expiry and 429 tests"],
    ["Rule tampering", "fields whitelisted; priority always recomputed", "tampered score 9 stored as 3"],
    ["Misconfiguration / DoS", "helmet headers; x-powered-by off; generic 500; 10 kB body limit", "header test; 413 test"],
], widths=[1.4, 3.0, 2.1], size=8.5)
para("**Discussion.** The results show that the business rule, the access rules and the validation are enforced where they "
     "must be (on the server) and that the interface reflects the stored state. A successful HTTP status was never taken as proof "
     "on its own. Tests and evidence compare the stored rows, which follows the course rule that a 2xx status does not prove the "
     "business result is correct.")

# ---------------------------------------------------------------- 10
heading("10. Conclusion")
para("FarmFix Hub delivers a complete, tested ServiceHub application for smart-farm maintenance. It meets every mandatory "
     "requirement of the brief: the three journeys, responsive and accessible pages, explicit state and modular JavaScript, a correct "
     "HTTP contract with server-side validation, CRUD on persistent SQLite data, positive/negative/business-rule tests, compatibility "
     "and accessibility checks, verified security controls, and a documented diagnosis case. Its contribution to data-driven "
     "agriculture is the Crop-Risk Priority Score. It turns an unordered list of fault reports into a ranked, deadline-driven work "
     "queue, so scarce repair time goes to the faults that threaten the crop most.")

# ---------------------------------------------------------------- 11
heading("11. Future Work")
for b in [
    "Receive faults directly from sensors and gateways (e.g. a sensor reporting 0% moisture for an hour opens a request automatically).",
    "Notifications (SMS/WhatsApp/e-mail) when a Critical request is created or becomes overdue.",
    "Arabic/English interface (multilingual, right-to-left layout).",
    "User management, password reset, multi-farm accounts.",
    "Configurable score tables per crop, and a new deadline rule for reopened requests (open item O4).",
    "Photo attachments, spare-parts tracking, and reports on mean time to repair per asset type.",
    "Deployment over HTTPS with a persistent rate-limit store.",
]:
    bullet(b)

# ---------------------------------------------------------------- 12
heading("12. Diagnosis Case and Known Limitations")
subheading("12.1 Insufficient-evidence diagnosis: \"some requests show Overdue too early\"")
para("**Initial evidence:** a screenshot showing a red Overdue badge, and GET /api/requests/2 returning 200 with overdue: true. "
     "Neither identifies the cause. Several causes produce exactly the same picture: a wrong hours table, an ambiguous stored "
     "timestamp parsed in another time zone, a wrong server clock, a wrong browser clock, or a different priority than the user believes.")
para("**Further evidence needed:** (E1) the raw stored created_at, deadline_at and priority_level from SQLite; (E2) the server's "
     "time zone and current time; (E3) timestamped request logs for the POST and the GET; (E4) how the code parses deadline_at, "
     "re-run under other TZ values; (E5) the browser's time and zone.")
para("**Root cause and fix:** an SQLite-style deadline such as '2026-12-01 14:00:00' carries no zone marker. JavaScript parses it "
     "as local time, so on a server in Cairo (UTC+2) the deadline moves 2 hours earlier. This was the failure mode planned in the "
     "proposal. The shipped code avoided it from the start, and `npm run diagnose` reproduces the defective design in isolation for "
     "the before/after comparison. In Cairo and Dubai the old format flags a request as overdue one hour before its real deadline, "
     "while the ISO-UTC format used by FarmFix Hub gives the correct answer in all four tested zones (evidence/diagnosis/"
     "overdue-before-after.md). A regression test keeps it fixed.")
subheading("12.2 Defects found and fixed during development")
d1b = D1[0][1] if D1 else "852"; d1a = D1[1][1] if len(D1) > 1 else "1248"
table(["#", "Defect", "Fix", "Evidence"], [
    ["D1", "Wide screens kept an empty 380 px detail column when nothing was selected",
     "two-column grid only when a request is selected (.has-detail)", f"before/after screenshots; table width {d1b}px → {d1a}px at 1280 px"],
    ["D2", "The browser's 'required' attribute hid the server's 400 message on the resolve form", "action forms use novalidate", "screenshot 13"],
    ["D3", "Successful logins counted toward the login rate limit", "skipSuccessfulRequests", "rate-limit evidence: 10 × 401 then 429"],
    ["D5", "npm install failed on a clean machine: npm tried to compile better-sqlite3 (no C++ tools)", ".npmrc ignore-scripts=true (prebuilt binaries are shipped); Node ≥ 22", "clean-install.txt: fresh copy installs, 54/54 tests"],
], widths=[0.4, 2.4, 1.9, 1.8], size=8.5)
subheading("12.3 Known limitations")
for b in [
    "Runs on local HTTP: set COOKIE_SECURE=true behind HTTPS in production.",
    "The rate limiter is in memory (it resets on restart).",
    "Accounts come from the seed; there is no user management or password reset.",
    "No pagination (adequate at farm scale).",
    "A reopened request keeps its original deadline.",
    "Screen-reader, Firefox and Safari checks were not automated and remain manual items.",
]:
    bullet(b)

# ---------------------------------------------------------------- 13
heading("13. Challenges and Solutions")
table(["Challenge", "Solution"], [
    ["Proving correctness beyond \"it returned 200\"", "Every success test reads the stored row; the HTTP evidence compares API output with a direct SQL query."],
    ["Testing time-dependent behaviour (deadlines, overdue, session expiry) without waiting hours", "Injectable clock: createApp({ now }); tests move the clock forward."],
    ["Keeping each test independent", "Each test file creates a fresh, seeded temporary SQLite file."],
    ["Showing real persistence", "The evidence script kills and restarts the actual server process."],
    ["One page that works on phones and desktops without duplicating markup", "A single semantic table restyled as cards with CSS Grid below 760 px."],
    ["Clear distinction between 400 / 403 / 404 / 409", "Fixed check order: value → existence/visibility → permission → workflow → note."],
    ["Setup worked on our machine but failed on a clean copy (native build)", "Clean-install test from git archive exposed it; fixed with .npmrc and documented Node ≥ 22."],
    ["Accessibility scan blocked by our own Content-Security-Policy", "The test browser bypasses CSP only for the axe injection; the CSP itself is verified in the security tests."],
], widths=[2.6, 3.9], size=8.5)

# ---------------------------------------------------------------- 14
heading("14. Recommendations")
for b in [
    "**Small family farms:** run it on one laptop in the farm office; workers report from their phones on the local Wi-Fi. Review the Critical and Overdue counters every morning.",
    "**Greenhouse and high-value crops:** keep the default tables; consider shorter deadlines for Critical faults on climate-control gateways.",
    "**Large or multi-site farms:** deploy behind HTTPS on a server, add notifications and separate sites before scaling.",
    "**Calibrate the score with the agronomist.** The point tables are simple, transparent lookup tables in one file and can be adjusted per crop.",
    "**Keep the evidence habit:** re-run `npm test` and the regression checklist after every change.",
]:
    bullet(b)

# ---------------------------------------------------------------- 15
heading("15. Individual Contributions")
para("Each member owns one side of the cross-layer journey and can explain one complete journey end-to-end. "
     "Security, testing and evidence were shared: each member tested their own part, and the evidence was produced together.")
table(["Member", "Main responsibilities", "Journey explained end-to-end"], [
    ["Haneen Sherif Shawky (233813)",
     "Front end: page structure (index.html), responsive CSS and accessibility; front-end JavaScript (state, render, events, API calls); "
     "README, report, slides and demo script. Shared: security and testing/evidence.",
     "J1 Browse / discover"],
    ["Ayman Mostafa Negm (237701)",
     "Server API: Express routes, server-side validation, status workflow and Crop-Risk Priority Score; database schema, seed data "
     "and SQL queries. Shared: security and testing/evidence.",
     "J3 Review / update"],
], widths=[1.7, 3.6, 1.2])
para("Both members can explain J2: Haneen the form and response handling, Ayman the validation, priority calculation and storage. "
     "Detailed file ownership: docs/individual-contributions.md.", size=9, italic=True)

# ---------------------------------------------------------------- references
heading("References")
for ref in [
    "MSA University, CSE362c/CSE5531 Web Design Concepts — Project Rules and Milestones, Fall 2026.",
    "FarmFix Hub Project Proposal (M0), Fall 2026.",
    "OWASP Foundation, \"OWASP Top 10:2021\", https://owasp.org/Top10/",
    "W3C, \"Web Content Accessibility Guidelines (WCAG) 2.2\", https://www.w3.org/TR/WCAG22/",
    "Express.js documentation (v5), https://expressjs.com/",
    "better-sqlite3 documentation, https://github.com/WiseLibs/better-sqlite3",
    "MDN Web Docs: Date.parse() date-time string format; <dialog> element; HTTP response status codes, https://developer.mozilla.org/",
    "Helmet documentation, https://helmetjs.github.io/",
]:
    bullet(ref)

# ---------------------------------------------------------------- appendix
heading("Appendix A. Setup and Evidence Index")
code("npm install\nnpm run db:reset\nnpm start              # http://localhost:3000  (accounts: README, password FarmFix2026!)\nnpm test               # automated tests\nnpm run evidence       # HTTP, screenshots, compatibility, diagnosis")
table(["Folder", "Contents"], [
    ["evidence/ui", "15 screenshots (375 px and 1280 px), state-before-after.json"],
    ["evidence/http", "captured requests/responses for auth, J1, J2 (incl. restart), J3, DELETE; SUMMARY.md"],
    ["evidence/validation", "J2 server-side validation cases"],
    ["evidence/quality", "test-results.txt, accessibility-axe, keyboard-walkthrough, compatibility, browser-console, clean-install"],
    ["evidence/security", "access control, injection/XSS/headers, rate limit"],
    ["evidence/diagnosis", "overdue before/after (4 time zones), D1 layout before/after"],
], widths=[1.6, 4.9])

OUT.parent.mkdir(parents=True, exist_ok=True)
doc.core_properties.title = "FarmFix Hub — Project Report"
doc.core_properties.author = "Haneen Sherif Shawky; Ayman Mostafa Negm"
doc.save(str(OUT))
print("saved", OUT)
