from pathlib import Path

PAGES = {"p/015e8dc1.html": (1200, 630), "p/09196ce8.html": (800, 1358), "p/26161bc3.html": (800, 854), "p/53cca926.html": (720, 1600)}
FONT_URL = "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=optional"

for name, (width, height) in PAGES.items():
    html = Path(name).read_text(encoding="utf-8")
    if FONT_URL not in html:
        raise SystemExit(f"{name}: expected Bengali font URL missing")
    if 'media="print" onload="this.media=\'all\'"' not in html:
        raise SystemExit(f"{name}: font stylesheet is not deferred")
    if "<noscript>" not in html or "</noscript>" not in html:
        raise SystemExit(f"{name}: no-JavaScript font fallback missing")
    if 'fetchpriority="high"' not in html or f'width="{width}" height="{height}"' not in html:
        raise SystemExit(f"{name}: existing hero image priority/dimensions changed")
    if "display=optional" not in html:
        raise SystemExit(f"{name}: optional font-display behavior changed")

print(f"Deferred font stylesheet and preserved hero image behavior on {len(PAGES)} slow post samples.")
