#!/usr/bin/env python3
"""Check responsive main-image candidates on six high-impression post pages."""
from html.parser import HTMLParser
from pathlib import Path
import re

POST_IDS = ("015e8dc1", "53cca926", "0772624a", "5d91e509", "7d56c9c9", "de6b20b1")

class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items = []
    def handle_starttag(self, tag, attrs):
        if tag.lower() == "img":
            self.items.append(dict(attrs))

for post_id in POST_IDS:
    page = Path("p") / f"{post_id}.html"
    parser = Images()
    parser.feed(page.read_text(encoding="utf-8"))
    hero = next((img for img in parser.items
                 if "lh3.googleusercontent.com/d/" in img.get("src", "")
                 and img.get("src", "").endswith("=w1200")), None)
    if not hero:
        raise SystemExit(f"{page}: original main image URL was not preserved")
    width = int(hero.get("width", "0"))
    height = int(hero.get("height", "0"))
    if width < 320 or height < 320:
        raise SystemExit(f"{page}: main image lost its intrinsic dimensions")
    srcset = hero.get("srcset", "")
    candidates = re.findall(r"(?:=w)(\d+) (\d+)w", srcset)
    if len(candidates) < 2 or any(a != b for a, b in candidates):
        raise SystemExit(f"{page}: responsive srcset width descriptors are invalid")
    if int(candidates[-1][1]) != width:
        raise SystemExit(f"{page}: srcset must retain the image's original intrinsic width")
    if hero.get("sizes") != "(max-width: 792px) calc(100vw - 32px), 728px":
        raise SystemExit(f"{page}: sizes do not match the post article column")
    if hero.get("fetchpriority") != "high":
        raise SystemExit(f"{page}: first post image must keep high fetch priority")
    if not (hero.get("width") and hero.get("height")):
        raise SystemExit(f"{page}: main image must reserve its intrinsic aspect ratio")

print(f"PASS: {len(POST_IDS)} high-impression post pages preserve original image URLs and use responsive srcset/sizes.")
