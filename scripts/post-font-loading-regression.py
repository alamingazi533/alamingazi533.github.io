from pathlib import Path

PAGES = ("p/015e8dc1.html", "p/53cca926.html")
FONT_URL = "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=optional"

for name in PAGES:
    html = Path(name).read_text(encoding="utf-8")
    if FONT_URL not in html:
        raise SystemExit(f"{name}: expected Bengali font URL missing")
    if 'media="print" onload="this.media=\'all\'"' not in html:
        raise SystemExit(f"{name}: font stylesheet is not deferred")
    if "<noscript>" not in html or "</noscript>" not in html:
        raise SystemExit(f"{name}: no-JavaScript font fallback missing")
    if 'fetchpriority="high"' not in html or 'width="1200" height="630"' not in html:
        raise SystemExit(f"{name}: existing hero image priority/dimensions changed")
    if "display=optional" not in html:
        raise SystemExit(f"{name}: optional font-display behavior changed")

print(f"Deferred font stylesheet and preserved hero image behavior on {len(PAGES)} slow post samples.")
