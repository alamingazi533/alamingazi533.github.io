#!/usr/bin/env python3
"""Regression checks for CLS and responsive-image markup on Lighthouse sample pages."""
from html.parser import HTMLParser
from pathlib import Path
import re

CATEGORY_PAGES = [Path("c") / f"{name}.html" for name in
                 ("alerts", "monetization", "recovery", "tax", "tips", "updates")]
POST_PAGES = [Path("p/09196ce8.html"), Path("p/26161bc3.html")]

class PageImages(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_post_list = False
        self.images = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "ul" and "pl" in (attrs.get("class") or "").split():
            self.in_post_list = True
        if tag == "img":
            self.images.append((attrs, self.in_post_list))
    def handle_endtag(self, tag):
        if tag == "ul" and self.in_post_list:
            self.in_post_list = False

errors = []
for page in CATEGORY_PAGES + POST_PAGES:
    source = page.read_text(encoding="utf-8")
    if "display=optional" not in source:
        errors.append(f"{page}: font stylesheet must use font-display=optional.")
    if 'media="print"' not in source or 'onload="this.media=\'all\'"' not in source:
        errors.append(f"{page}: Google Fonts stylesheet must be non-render-blocking with a noscript fallback.")
    if page in CATEGORY_PAGES:
        audit = PageImages()
        audit.feed(source)
        thumbs = [attrs for attrs, in_list in audit.images if in_list]
        if not thumbs:
            errors.append(f"{page}: no category thumbnails were found.")
        for attrs in thumbs:
            src = attrs.get("src", "(missing src)")
            if (attrs.get("width"), attrs.get("height")) != ("112", "74"):
                errors.append(f"{page}: thumbnail must reserve 112x74 layout space: {src}")
            if attrs.get("loading") != "lazy":
                errors.append(f"{page}: thumbnail must remain lazy-loaded: {src}")
            if attrs.get("sizes") != "112px":
                errors.append(f"{page}: thumbnail sizes must match its 112px display: {src}")
            if not all(part in attrs.get("srcset", "") for part in ("112w", "224w", "448w")):
                errors.append(f"{page}: thumbnail needs 112/224/448 responsive candidates: {src}")
    else:
        audit = PageImages()
        audit.feed(source)
        for attrs, _ in audit.images:
            if attrs.get("src") and not (attrs.get("width") and attrs.get("height")):
                errors.append(f"{page}: image lacks intrinsic dimensions: {attrs.get('src')}")

home = Path("index.html").read_text(encoding="utf-8")
if not re.search(r'<img[^>]*class="profile-pic"[^>]*width="150"[^>]*height="150"[^>]*loading="eager"[^>]*fetchpriority="high"', home):
    errors.append("index.html: main profile image must keep explicit 150x150 dimensions and high priority.")
if ".mag-img{" not in home or "aspect-ratio:16/9" not in home:
    errors.append("index.html: homepage card images must reserve their 16:9 layout box.")

if errors:
    print("\n".join(errors))
    raise SystemExit(f"Performance markup audit failed with {len(errors)} issue(s).")
print(f"Performance markup audit passed: {len(CATEGORY_PAGES)} categories, {len(POST_PAGES)} post pages, and homepage image layout.")
