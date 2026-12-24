from pathlib import Path

PAGES = {
    "p/015e8dc1.html": {
        "dimensions": (1200, 630),
        "font_url": "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Noto+Serif+Bengali:wght@600&display=optional",
    },
    "p/09196ce8.html": {
        "dimensions": (800, 1358),
        "font_url": "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=optional",
    },
    "p/26161bc3.html": {
        "dimensions": (800, 854),
        "font_url": "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=optional",
    },
    "p/53cca926.html": {
        "dimensions": (720, 1600),
        "font_url": "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=optional",
    },
}

for name, config in PAGES.items():
    html = Path(name).read_text(encoding="utf-8")
    width, height = config["dimensions"]
    if config["font_url"] not in html:
        raise SystemExit(f"{name}: expected Bengali font URL missing")
    if "media=\"print\" onload=\"this.media='all'\"" not in html:
        raise SystemExit(f"{name}: font stylesheet is not deferred")
    if "<noscript>" not in html or "</noscript>" not in html:
        raise SystemExit(f"{name}: no-JavaScript font fallback missing")
    if 'fetchpriority="high"' not in html or f'width="{width}" height="{height}"' not in html:
        raise SystemExit(f"{name}: existing hero image priority/dimensions changed")
    if "display=optional" not in config["font_url"]:
        raise SystemExit(f"{name}: optional font-display behavior changed")

# The target page only uses Hind Siliguri 400/600/700 and Noto Serif Bengali 600.
# Keep the other monitored pages on their existing font request until separately audited.
target_url = PAGES["p/015e8dc1.html"]["font_url"]
if "Hind+Siliguri:wght@400;500;600;700" in target_url or "Noto+Serif+Bengali:wght@600;700" in target_url:
    raise SystemExit("015e8dc1.html: unused font weights must not be requested")

print(f"PASS: deferred Bengali font loading, page-specific font subsets, and preserved hero behavior on {len(PAGES)} slow post samples.")
