#!/usr/bin/env python3
"""Regression checks for the Lighthouse-confirmed CLS and category image issues."""
import re
from pathlib import Path

category_pages = sorted(Path("c").glob("*.html"))
if not category_pages:
    raise SystemExit("No category pages found")

for page in category_pages:
    html = page.read_text(encoding="utf-8")
    if "display=optional" not in html:
        raise SystemExit(f"{page}: Google Fonts must use display=optional to avoid late font swaps")
    for tag in re.findall(r"<img\\b[^>]*>", html, re.I):
        src = re.search(r"""\\bsrc\\s*=\\s*["']([^"']+)["']""", tag, re.I)
        if src and re.search(r"=w1200(?:$|[&#])", src.group(1)):
            raise SystemExit(f"{page}: category thumbnail still requests a 1200px source")

for name in ("p/09196ce8.html", "p/26161bc3.html"):
    page = Path(name)
    html = page.read_text(encoding="utf-8")
    if "display=optional" not in html:
        raise SystemExit(f"{page}: Google Fonts must use display=optional to avoid late font swaps")

print(f"PASS: {len(category_pages)} category pages and 2 Lighthouse-sampled post pages.")
