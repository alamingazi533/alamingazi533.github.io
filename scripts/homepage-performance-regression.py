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

# Live chat must remain user-triggerable while its heavy widget waits until after
# the initial homepage render window.
if "window.__loadTawk = loadTawk" not in html:
    raise SystemExit("Tawk user-triggered loader hook is missing")
if "window.__loadTawk();" not in html:
    raise SystemExit("Live chat button no longer triggers Tawk loading")
if "},12000);" not in html:
    raise SystemExit("Tawk initial-load delay is missing")
if "requestIdleCallback(loadTawk,{timeout:3000})" not in html:
    raise SystemExit("Tawk idle-load fallback is missing")
print("PASS: Tawk is deferred but remains available on explicit chat request.")
