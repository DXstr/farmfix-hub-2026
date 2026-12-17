"""Builds presentation/FarmFix_Hub_Presentation.pptx (16:9). Usage: python scripts/build_slides.py"""
import re
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Emu, Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
GREEN = RGBColor(0x2F, 0x6B, 0x3A)
DARK = RGBColor(0x1D, 0x2A, 0x1F)
MUTED = RGBColor(0x56, 0x64, 0x5A)
BLUE = RGBColor(0x1F, 0x4E, 0x79)
RED = RGBColor(0xB3, 0x26, 0x1E)
LIGHT = RGBColor(0xF3, 0xF8, 0xF1)

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]
W, H = prs.slide_width, prs.slide_height


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


TESTS = re.search(r"pass (\d+)", read("evidence/quality/test-results.txt")).group(1)
HTTP = re.search(r"(\d+ of \d+) checks passed", read("evidence/http/SUMMARY.md")).group(1)
COMPAT = re.search(r"(\d+ of \d+) runs passed", read("evidence/quality/compatibility.md")).group(1)


def text(slide, x, y, w, h, content, size=18, color=DARK, bold=False, align=PP_ALIGN.LEFT):
    tb = slide.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    lines = content if isinstance(content, list) else [content]
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        bullet = line.startswith("• ")
        for j, part in enumerate(re.split(r"(\*\*[^*]+\*\*)", line)):
            if not part:
                continue
            r = p.add_run()
            r.text = part[2:-2] if part.startswith("**") else part
            r.font.size = Pt(size)
            r.font.color.rgb = color
            r.font.bold = bold or part.startswith("**")
            r.font.name = "Segoe UI"
        p.space_after = Pt(8 if bullet else 4)
    return tb


def slide(title, subtitle=None):
    s = prs.slides.add_slide(BLANK)
    bar = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, Inches(1.05))
    bar.fill.solid(); bar.fill.fore_color.rgb = GREEN; bar.line.fill.background()
    text(s, Inches(0.5), Inches(0.18), Inches(11.5), Inches(0.8), title, size=30, color=RGBColor(255, 255, 255), bold=True)
    if subtitle:
        text(s, Inches(0.5), Inches(1.15), Inches(12.3), Inches(0.5), subtitle, size=16, color=MUTED)
    n = len(prs.slides)
    text(s, Inches(11.3), Inches(7.05), Inches(1.8), Inches(0.35), f"FarmFix Hub · {n}", size=11, color=MUTED, align=PP_ALIGN.RIGHT)
    return s


def picture(s, rel, x, y, max_w, max_h):
    path = ROOT / rel
    iw, ih = Image.open(path).size
    scale = min(max_w / iw, max_h / ih)
    w, h = int(iw * scale), int(ih * scale)
    s.shapes.add_picture(str(path), x + (max_w - w) // 2, y, w, h)


def card(s, x, y, w, h, title, body, title_color=GREEN, size=15):
    box = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    box.fill.solid(); box.fill.fore_color.rgb = LIGHT; box.line.color.rgb = GREEN
    box.adjustments[0] = 0.08
    text(s, x + Inches(0.15), y + Inches(0.1), w - Inches(0.3), Inches(0.5), title, size=size + 3, color=title_color, bold=True)
    text(s, x + Inches(0.15), y + Inches(0.6), w - Inches(0.3), h - Inches(0.7), body, size=size)


# 1 Title
s = prs.slides.add_slide(BLANK)
bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, W, H); bg.fill.solid(); bg.fill.fore_color.rgb = GREEN; bg.line.fill.background()
white = RGBColor(255, 255, 255)
text(s, Inches(0.8), Inches(1.6), Inches(11.5), Inches(1.2), "FarmFix Hub", size=54, color=white, bold=True)
text(s, Inches(0.8), Inches(2.7), Inches(11.5), Inches(0.8), "A smart-farm service desk that ranks every maintenance request by crop risk", size=24, color=white)
text(s, Inches(0.8), Inches(4.3), Inches(11.5), Inches(1.6), [
    "Haneen Sherif Shawky (233813) · Ayman Mostafa Negm (237701)",
    "CSE5531 / CSE362c Web Design Concepts · Dr. Ahmed Ayoub",
    "Department of Computer Systems Engineering, MSA University · Fall 2026",
], size=18, color=white)

# 2 Problem
s = slide("The problem", "Faults on a working farm are reported by phone or chat")
card(s, Inches(0.5), Inches(1.9), Inches(3.95), Inches(4.6), "What goes wrong", [
    "• Reports get lost", "• Nobody knows which one is urgent", "• A minor issue is fixed first while a pump fails at flowering", "• No history of who did what"], title_color=RED)
card(s, Inches(4.7), Inches(1.9), Inches(3.95), Inches(4.6), "Who experiences it", [
    "• **Farm workers** who report faults", "• **Technicians** who repair them", "• **The farm manager** who decides what to fix first"])
card(s, Inches(8.9), Inches(1.9), Inches(3.95), Inches(4.6), "Our service", [
    "• One place to **report** a fault", "• **Ranked automatically** by crop risk", "• **Assigned** to a technician", "• **Tracked** to resolution with a full timeline"])

# 3 Unique idea
s = slide("What makes it different: the Crop-Risk Priority Score", "Computed on the server; any priority sent by the browser is ignored")
picture(s, "docs/diagrams/priority.png", Inches(0.5), Inches(1.8), Inches(8.2), Inches(4.2))
card(s, Inches(8.95), Inches(1.8), Inches(3.9), Inches(4.6), "Example", [
    "Pump failure, high urgency:", "• at **flowering**: 3 + 3 + 3 = **9 → Critical, 4 h**", "• at **seedling**: 3 + 3 + 1 = **7 → High, 24 h**",
    "The deadline drives an automatic **Overdue** flag.", "Tested on all 84 combinations."], size=15)

# 4 Architecture
s = slide("Architecture", "Browser → Express API → SQLite file. Every protective rule runs on the server")
picture(s, "docs/diagrams/architecture.png", Inches(0.5), Inches(1.75), Inches(12.3), Inches(5.2))

# 5 J1
s = slide("J1 Browse / discover", "GET /api/requests?status=open&priority=critical&q=pump → 200 JSON array, scoped by role")
picture(s, "evidence/ui/05-filter-pump-critical-1280.png", Inches(0.4), Inches(1.75), Inches(8.6), Inches(5.1))
picture(s, "report/img/mobile-board.png", Inches(9.2), Inches(1.75), Inches(3.7), Inches(5.1))

# 6 J2
s = slide("J2 Create / submit", "POST /api/requests → 201 Created · 400 field errors · 409 duplicate · 401 without session")
picture(s, "report/img/mobile-validation.png", Inches(0.4), Inches(1.75), Inches(2.9), Inches(5.2))
picture(s, "report/img/mobile-created.png", Inches(3.4), Inches(1.75), Inches(2.9), Inches(5.2))
text(s, Inches(6.5), Inches(1.75), Inches(6.4), Inches(5.2), [
    "**Server-side rules (validation.js)**",
    "• Logged in, else 401",
    "• Location 2–60, crop 2–40, description 15–500 chars **after trimming**",
    "• Asset, growth stage, urgency from fixed lists",
    "• No open request for the same asset in the same field → 409",
    "• Priority, status, requester **never taken from the browser**",
    "**Saved:** request + first history row in one transaction",
    "**Proof:** row read back after a real server restart (new PID)",
], size=17)

# 7 J3
s = slide("J3 Review / update", "Only the manager assigns, closes, reopens · only the assigned technician progresses")
picture(s, "docs/diagrams/workflow.png", Inches(0.4), Inches(1.7), Inches(12.5), Inches(2.1))
picture(s, "report/img/j3-resolved-top.png", Inches(0.4), Inches(3.9), Inches(6.4), Inches(3.1))
text(s, Inches(6.9), Inches(4.0), Inches(6.0), Inches(3.0), [
    "• PATCH /api/requests/:id/assign (manager)", "• PATCH /api/requests/:id/status",
    "• Another technician → **403**, skip a step → **409**, no note → **400**",
    "• Badge, timeline and counters update; Overdue clears on resolve"], size=16)

# 8 Front end
s = slide("Front end: event → state → derived data → render", "Vanilla ES modules, no framework")
card(s, Inches(0.5), Inches(1.9), Inches(2.95), Inches(3.6), "main.js", ["Events: filter input (250 ms debounce), row click, form submit", "Calls the API, then setState"], size=14)
card(s, Inches(3.65), Inches(1.9), Inches(2.95), Inches(3.6), "api.js", ["The only module that uses fetch", "Errors → ApiError(status, details)"], size=14)
card(s, Inches(6.8), Inches(1.9), Inches(2.95), Inches(3.6), "state.js", ["One explicit state object", "Derived: \"1 of 12 requests\", allowed actions"], size=14)
card(s, Inches(9.95), Inches(1.9), Inches(2.95), Inches(3.6), "render.js", ["state → DOM", "createElement + textContent only (XSS-safe)"], size=14)
text(s, Inches(0.5), Inches(5.75), Inches(12.4), Inches(1.2), [
    "Responsive: cards < 760 px, table ≥ 760 px, side panel ≥ 1100 px · Accessible: labels, fieldset/legend, aria-live, aria-invalid, native <dialog>, skip link, visible focus"], size=15, color=MUTED)

# 9 Data & API
s = slide("Data, CRUD and the HTTP contract")
text(s, Inches(0.5), Inches(1.4), Inches(6.0), Inches(5.6), [
    "**SQLite file (better-sqlite3)**",
    "• users · requests · status_history · sessions",
    "• CHECK constraints, foreign keys, cascade delete, indexes",
    "• Timestamps: ISO-8601 UTC with Z",
    "• Parameterized SQL only",
    "**CRUD**",
    "• Create POST · Read GET · Update PATCH · Delete DELETE",
    "• Data survives a restart (tested + real process restart)",
], size=17)
text(s, Inches(6.8), Inches(1.4), Inches(6.1), Inches(5.6), [
    "**Status codes used on purpose**",
    "• 200 / 201 / 204 success",
    "• 400 validation · 401 no session",
    "• 403 wrong role or person · 404 unknown",
    "• 409 duplicate or illegal transition",
    "• 413 body too large · 429 too many failed logins",
    "• 500 generic, no stack trace",
], size=17)

# 10 Security
s = slide("Security: threats → controls → verified")
rows = [
    ("Broken access control", "role from server session; assignee check", "403 tests, row unchanged"),
    ("SQL injection", "bound parameters; LIKE escaped", "' OR 1=1 -- returns nothing extra"),
    ("XSS", "textContent; CSP script-src 'self'", "payload stored as text; no innerHTML"),
    ("Password guessing", "bcrypt; 10 failed / 15 min → 429", "10 × 401 then 429"),
    ("Session theft / CSRF", "HttpOnly SameSite=Strict; hashed token; 8 h", "cookie-flag + expiry tests"),
    ("Rule tampering", "fields whitelisted; score recomputed", "sent 9 → stored 3"),
]
tbl = s.shapes.add_table(len(rows) + 1, 3, Inches(0.5), Inches(1.5), Inches(12.3), Inches(4.8)).table
for c, h in enumerate(["Threat", "Control", "Evidence"]):
    tbl.cell(0, c).text = h
for r, row in enumerate(rows, start=1):
    for c, v in enumerate(row):
        tbl.cell(r, c).text = v
for r in range(len(rows) + 1):
    for c in range(3):
        for p in tbl.cell(r, c).text_frame.paragraphs:
            for run in p.runs:
                run.font.size = Pt(16); run.font.name = "Segoe UI"

# 11 Quality
s = slide("Quality evidence (real output, reproducible)")
for i, (big, small) in enumerate([(f"{TESTS}/{TESTS}", "automated tests pass\n(journeys, business rule, security)"),
                                  (HTTP, "HTTP checks against the real server, incl. restart"),
                                  (COMPAT, "browser runs: Chrome + Edge × 5 widths"),
                                  ("0", "axe-core accessibility violations")]):
    x = Inches(0.5 + i * 3.15)
    card(s, x, Inches(1.7), Inches(2.95), Inches(2.6), big, [small], size=15)
text(s, Inches(0.5), Inches(4.7), Inches(12.3), Inches(2.2), [
    "• Every success test also checks the **stored row**: a 200 alone is not proof",
    "• Keyboard-only walkthrough, regression checklist R1–R10, clean install from the tagged archive",
    "• Commands: npm test · npm run evidence"], size=17)

# 12 Diagnosis
s = slide("Diagnosis case: \"some requests show Overdue too early\"", "A screenshot and a 200 OK show the symptom, not the cause")
text(s, Inches(0.5), Inches(1.75), Inches(6.1), Inches(5.2), [
    "**Extra evidence needed**",
    "• E1 stored created_at / deadline_at / level",
    "• E2 server time zone and clock",
    "• E3 timestamped request logs",
    "• E4 how the code parses the deadline (vary TZ)",
    "• E5 browser time and zone",
    "**Root cause:** zone-less '2026-12-01 14:00:00' is parsed as **local** time",
    "**Fix:** ISO-8601 UTC with Z + regression test",
], size=16)
card(s, Inches(6.9), Inches(1.75), Inches(5.95), Inches(4.6), "npm run diagnose", [
    "Deadline 14:00Z, checked at 13:00Z:", "UTC: old false · new false", "Africa/Cairo: old **true (2 h early)** · new false", "Asia/Dubai: old **true (4 h early)** · new false",
    "America/New_York: old false (5 h late) · new false",
    "The defective design is reproduced in isolation; the shipped code used ISO-UTC from the start."], size=14)

# 13 Defects
s = slide("Real defect fixed with before/after evidence (D1)", "Wide screens kept an empty detail column → table 852 px before, 1248 px after (1280 px viewport)")
picture(s, "evidence/diagnosis/D1-layout-before.png", Inches(0.4), Inches(1.75), Inches(6.2), Inches(3.9))
picture(s, "evidence/diagnosis/D1-layout-after.png", Inches(6.75), Inches(1.75), Inches(6.2), Inches(3.9))
text(s, Inches(0.5), Inches(5.85), Inches(12.3), Inches(1.2), [
    "Also fixed: D2 browser 'required' hid the server's 400 on the resolve form · D3 successful logins counted toward the rate limit · D5 clean install failed (native build) → .npmrc"], size=15, color=MUTED)

# 14 Limitations & future
s = slide("Limitations and future work")
card(s, Inches(0.5), Inches(1.5), Inches(6.0), Inches(5.3), "Known limitations (honest)", [
    "• Local HTTP; set COOKIE_SECURE behind HTTPS", "• In-memory rate limiter", "• Accounts only from seed data",
    "• No pagination", "• Reopened request keeps its old deadline", "• Screen reader / Firefox / Safari: manual checks"], title_color=RED, size=15)
card(s, Inches(6.85), Inches(1.5), Inches(6.0), Inches(5.3), "Future work", [
    "• Requests opened automatically by sensors", "• SMS / WhatsApp alerts for Critical and Overdue", "• Arabic / English interface",
    "• User management and password reset", "• Score tables per crop", "• Mean-time-to-repair reports"], size=15)

# 15 Demo + questions
s = slide("Live demo, then questions")
text(s, Inches(0.5), Inches(1.5), Inches(12.3), Inches(5.3), [
    "1. Manager: filter \"pump\" + Critical → Network tab GET 200 → state object → detail timeline → phone width",
    "2. Worker: invalid report → 400 field errors → valid report → 201, Critical 9, 4 h → duplicate → 409",
    "3. Restart the server → the request is still there (SQLite file)",
    "4. Manager assigns → other technician 403 → assigned technician starts, resolves (note) → manager closes",
    "5. npm test → 54 passing",
    "",
    "Thank you. Questions?",
], size=20)

out = ROOT / "presentation" / "FarmFix_Hub_Presentation.pptx"
out.parent.mkdir(parents=True, exist_ok=True)
prs.save(str(out))
print("saved", out, len(prs.slides), "slides")
