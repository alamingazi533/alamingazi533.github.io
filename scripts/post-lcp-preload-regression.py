#!/usr/bin/env python3
"""Guard early responsive preload hints for the two remaining slow post LCP images."""
from html.parser import HTMLParser
from pathlib import Path

EXPECTED = {
    "p/015e8dc1.html": "1pB-EzRc97lPLG2pOxrsYYGkPUPiwdH2u",
    "p/53cca926.html": "15o4FfF_q0EiROnXRNwrhH6RdLIYs9pZS",
}

class HeadLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.images = []
    def handle_starttag(self, tag, attrs):
        item = dict(attrs)
        if tag == "link":
            self.links.append(item)
        elif tag == "img":
            self.images.append(item)

for filename, image_id in EXPECTED.items():
    parser = HeadLinks()
    parser.feed(Path(filename).read_text(encoding="utf-8"))
    preloads = [
        link for link in parser.links
        if link.get("rel") == "preload"
        and link.get("as") == "image"
        and image_id in link.get("href", "")
    ]
    if len(preloads) != 1:
        raise SystemExit(f"{filename}: expected exactly one matching image preload, found {len(preloads)}")
    preload = preloads[0]
    for attr in ("imagesrcset", "imagesizes"):
        if not preload.get(attr):
            raise SystemExit(f"{filename}: image preload missing {attr}")
    if preload.get("fetchpriority") != "high":
        raise SystemExit(f"{filename}: preload must have high fetch priority")
    if not any(image_id in img.get("src", "") and img.get("fetchpriority") == "high"
               for img in parser.images):
        raise SystemExit(f"{filename}: matching rendered image must retain high fetch priority")
print(f"PASS: {len(EXPECTED)} slow post LCP images have responsive high-priority preload hints.")
