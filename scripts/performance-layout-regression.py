#!/usr/bin/env python3
"""Regression checks for category CLS and responsive thumbnail layout."""
from html.parser import HTMLParser
from pathlib import Path
import re

class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items = []
    def handle_starttag(self, tag, attrs):
        if tag.lower() == "img":
            self.items.append(dict(attrs))

category_pages = sorted(Path("c").glob("*.html"))
if not category_pages:
    raise SystemExit("No category pages found")

thumbnail_count = 0
for page in category_pages:
    html = page.read_text(encoding="utf-8")
    if "display=optional" not in html:
        raise SystemExit(f"{page}: Google Fonts must use display=optional to avoid late font swaps")
    parser = Images()
    parser.feed(html)
    for img in parser.items:
        if (img.get("width"), img.get("height")) != ("112", "74"):
            continue
        thumbnail_count += 1
        src = img.get("src", "")
        if re.search(r"=w1200(?:$|[&#])", src):
            raise SystemExit(f"{page}: category thumbnail still requests a 1200px source")
        if img.get("loading") != "lazy":
            raise SystemExit(f"{page}: category thumbnail must remain lazy-loaded: {src}")
        if img.get("sizes") != "112px":
            raise SystemExit(f"{page}: category thumbnail sizes must match its 112px slot: {src}")
        if not all(x in img.get("srcset", "") for x in ("112w", "224w", "448w")):
            raise SystemExit(f"{page}: responsive thumbnail candidates are missing: {src}")

if thumbnail_count < 300:
    raise SystemExit(f"Expected at least 300 responsive category thumbnails, found {thumbnail_count}")

for name in ("p/09196ce8.html", "p/26161bc3.html", "p/015e8dc1.html", "p/53cca926.html"):
    page = Path(name)
    html = page.read_text(encoding="utf-8")
    if "display=optional" not in html:
        raise SystemExit(f"{page}: Google Fonts must use display=optional to avoid late font swaps")

print(f"PASS: {len(category_pages)} category pages, {thumbnail_count} responsive thumbnails and 4 sampled post font layouts.")
