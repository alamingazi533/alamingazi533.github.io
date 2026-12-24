#!/usr/bin/env python3
"""Guard homepage font loading and first visible magazine image priority."""
from pathlib import Path

html = Path("index.html").read_text(encoding="utf-8")
js = Path("site-app.js").read_text(encoding="utf-8")
active_fonts = [
    line for line in html.splitlines()
    if "fonts.googleapis.com/css2" in line and 'rel="stylesheet"' in line
    and "media=" in line
]
if len(active_fonts) != 1 or "display=optional" not in active_fonts[0]:
    raise SystemExit("Homepage must keep one deferred Google Fonts stylesheet with display=optional")
if "fonts.gstatic.com" not in html or 'rel="preconnect"' not in html:
    raise SystemExit("Google Fonts asset preconnect is missing")
if "function magMedia(p, prioritize)" not in js or "magMedia(p, true)" not in js:
    raise SystemExit("Magazine lead image priority wiring is missing")
if 'fetchpriority="high"' not in js or "prioritize ? 'eager' : 'lazy'" not in js:
    raise SystemExit("Lead image must be eager/high priority and remaining images lazy")
print("PASS: homepage font loading and lead image priority.")
