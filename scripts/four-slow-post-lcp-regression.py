#!/usr/bin/env python3
"""Guard WebP hero preloads and JPEG fallbacks on monitored slow posts."""
from html.parser import HTMLParser
from pathlib import Path
import re

PAGES = {
    "p/015e8dc1.html": ("1pB-EzRc97lPLG2pOxrsYYGkPUPiwdH2u", (480, 800, 1200)),
    "p/53cca926.html": ("15o4FfF_q0EiROnXRNwrhH6RdLIYs9pZS", (480, 720)),
}

class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.images, self.sources = [], [], []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link":
            self.links.append(attrs)
        elif tag == "img":
            self.images.append(attrs)
        elif tag == "source":
            self.sources.append(attrs)

for filename, (image_id, widths) in PAGES.items():
    parser = Markup()
    parser.feed(Path(filename).read_text(encoding="utf-8"))
    hero = next((img for img in parser.images if image_id in img.get("src", "")), None)
    if not hero:
        raise SystemExit(f"{filename}: JPEG fallback hero missing")
    if hero.get("width") not in ("1200", "720") or not hero.get("height"):
        raise SystemExit(f"{filename}: intrinsic dimensions missing")
    if hero.get("fetchpriority") != "high" or hero.get("loading") == "lazy":
        raise SystemExit(f"{filename}: hero priority regression")
    if not hero.get("src", "").endswith("=w1200"):
        raise SystemExit(f"{filename}: JPEG fallback changed")
    webp = [source for source in parser.sources if source.get("type") == "image/webp" and image_id in source.get("srcset", "")]
    if len(webp) != 1:
        raise SystemExit(f"{filename}: expected one WebP source")
    pairs = re.findall(r"=w([0-9]+)-rw ([0-9]+)w", webp[0]["srcset"])
    if any(a != b for a, b in pairs):
        raise SystemExit(f"{filename}: WebP width descriptors mismatch")
    actual = tuple(int(a) for a, b in pairs)
    if actual != widths:
        raise SystemExit(f"{filename}: WebP candidates mismatch: {actual}")
    preloads = [link for link in parser.links if link.get("rel") == "preload" and link.get("as") == "image" and image_id in link.get("href", "")]
    if len(preloads) != 1 or preloads[0].get("type") != "image/webp":
        raise SystemExit(f"{filename}: expected one WebP image preload")
    if preloads[0].get("imagesrcset") != webp[0].get("srcset"):
        raise SystemExit(f"{filename}: preload and WebP source candidates differ")
    if preloads[0].get("fetchpriority") != "high":
        raise SystemExit(f"{filename}: preload priority regression")
print(f"PASS: {len(PAGES)} slow post heroes use responsive WebP with JPEG fallback.")
