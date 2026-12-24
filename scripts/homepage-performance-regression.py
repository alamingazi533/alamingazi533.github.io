#!/usr/bin/env python3
"""Guard homepage font stability, reserved image geometry and correct loading priority."""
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
if ".top-action-bar{" not in html or "min-height:36px" not in html or "line-height:20px" not in html:
    raise SystemExit("Homepage action bar must reserve a stable 36px row before the profile image")
if ".big-visit-count .bvc-num" not in html or ".stats-bar .stat-num" not in html:
    raise SystemExit("Dynamic homepage counters must reserve stable numeric geometry")
if not ('class="profile-pic"' in html and 'width="150"' in html and 'height="150"' in html
        and 'loading="eager"' in html and 'fetchpriority="high"' in html):
    raise SystemExit("The above-the-fold profile image must keep reserved dimensions and high priority")
if "function magMedia(p, sizes)" not in js:
    raise SystemExit("Magazine card helper must support responsive size hints")
if "loading=\"lazy\" decoding=\"async\"" not in js:
    raise SystemExit("Below-the-fold magazine images must remain lazy-loaded")
if "fetchpriority=\"high\"" in js or "magMedia(p, true)" in js:
    raise SystemExit("Below-the-fold magazine images must not outrank the actual above-the-fold content")
if 'width="1200" height="675"' not in js:
    raise SystemExit("Magazine image boxes must reserve their existing 16:9 layout geometry")
if not all(x in js for x in ("=w320 320w", "=w640 640w", "=w960 960w", "=w1200 1200w")):
    raise SystemExit("Googleusercontent magazine images must expose responsive width candidates")
print("PASS: homepage fonts, header/counter geometry, image sizing and loading priority.")
