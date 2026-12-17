"""Converts Markdown files to styled PDF with headless Chrome.
Usage: python scripts/md_to_pdf.py <input.md> <output.pdf> [<input.md> <output.pdf> ...]"""
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import markdown

CHROME = next(p for p in [os.environ.get("CHROME_PATH", ""), r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                          r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"] if p and Path(p).exists())
CSS = """
body{font-family:"Segoe UI",Arial,sans-serif;font-size:10.5pt;line-height:1.45;color:#1d2a1f;margin:0}
h1{color:#1F4E79;font-size:20pt;border-bottom:2px solid #2f6b3a;padding-bottom:4px;margin-top:22px}
h2{color:#1F4E79;font-size:14pt;margin-top:20px}
h3{color:#234f2b;font-size:12pt}
table{border-collapse:collapse;width:100%;margin:8px 0;font-size:9pt;page-break-inside:auto}
th,td{border:1px solid #c9d3c6;padding:4px 6px;vertical-align:top;text-align:left}
th{background:#eef2ea}
tr{page-break-inside:avoid}
code{font-family:Consolas,monospace;font-size:9pt;background:#f2f4f0;padding:0 3px;border-radius:3px}
pre{background:#f2f4f0;padding:8px;border-radius:6px;white-space:pre-wrap;font-size:9pt}
pre code{background:none;padding:0}
blockquote{border-left:4px solid #2f6b3a;margin:8px 0;padding:4px 12px;background:#f3f8f1}
hr{border:0;border-top:1px solid #c9d3c6;margin:18px 0}
p strong{color:#16301b}
"""

args = sys.argv[1:]
for src, dst in zip(args[::2], args[1::2]):
    text = Path(src).read_text(encoding="utf-8")
    # Python-Markdown needs a blank line before a list (GitHub does not): add one where missing.
    lines, out_lines = text.split("\n"), []
    item = re.compile(r"^\s*([-*]|\d+\.)\s")
    for i, line in enumerate(lines):
        prev = out_lines[-1] if out_lines else ""
        if item.match(line) and prev.strip() and not item.match(prev) and not prev.startswith(("|", "```", "    ")):
            out_lines.append("")
        out_lines.append(line)
    text = "\n".join(out_lines)
    html = markdown.markdown(text, extensions=["tables", "fenced_code", "sane_lists"])
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(f"<!doctype html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{html}</body></html>")
        tmp = f.name
    out = str(Path(dst).resolve())
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={out}",
                    Path(tmp).as_uri()], check=True, capture_output=True)
    os.unlink(tmp)
    print("saved", out, Path(out).stat().st_size, "bytes")
