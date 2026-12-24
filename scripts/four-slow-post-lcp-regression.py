#!/usr/bin/env python3
"""Regression guard for the four specifically monitored slow post-page LCP images."""
from html.parser import HTMLParser
from pathlib import Path
import re

PAGES = {
    "p/015e8dc1.html": {
        "image_id": "1pB-EzRc97lPLG2pOxrsYYGkPUPiwdH2u",
        "mode": "preload",
        "width": 1200,
        "height": 630,
        "srcset_widths": (480, 800, 1200),
    },
    "p/09196ce8.html": {
        "asset": "fb-advanced-protection-is-on.jpg",
        "mode": "eager",
        "width": 800,
        "height": 1358,
    },
    "p/26161bc3.html": {
        "asset": "fb-sent-friend-requests-limit.jpg",
        "mode": "eager",
        "width": 800,
        "height": 854,
    },
    "p/53cca926.html": {
        "image_id": "15o4FfF_q0EiROnXRNwrhH6RdLIYs9pZS",
        "mode": "preload",
        "width": 720,
        "height": 1600,
        "srcset_widths": (480, 720),
    },
}

class LcpMarkup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.images = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag.lower() == "link":
            self.links.append(attrs)
        elif tag.lower() == "img":
            self.images.append(attrs)

for filename, expected in PAGES.items():
    parser = LcpMarkup()
    parser.feed(Path(filename).read_text(encoding="utf-8"))
    if not parser.images:
        raise SystemExit(f"{filename}: no image element found")

    hero = parser.images[0]
    src = hero.get("src", "")
    identity = expected.get("image_id") or expected.get("asset")
    if identity not in src:
        raise SystemExit(f"{filename}: expected existing hero image is no longer the first image")
    if hero.get("width") != str(expected["width"]) or hero.get("height") != str(expected["height"]):
        raise SystemExit(f"{filename}: hero intrinsic dimensions changed")
    if hero.get("fetchpriority") != "high":
        raise SystemExit(f"{filename}: hero image must retain fetchpriority=high")
    if hero.get("loading") == "lazy":
        raise SystemExit(f"{filename}: above-the-fold hero image must not be lazy-loaded")

    if expected["mode"] == "eager":
        if hero.get("loading") != "eager":
            raise SystemExit(f"{filename}: hero image must remain eager-loaded")
        if "srcset" in hero or "srcset" in hero:
            # Existing local WebP/JPEG picture source strategy is intentionally unchanged.
            pass
        if any(identity in link.get("href", "") for link in parser.links
               if link.get("rel") == "preload" and link.get("as") == "image"):
            raise SystemExit(f"{filename}: unexpected new preload; keep this page's existing strategy unchanged")
    else:
        preloads = [
            link for link in parser.links
            if link.get("rel") == "preload" and link.get("as") == "image"
            and identity in link.get("href", "")
        ]
        if len(preloads) != 1:
            raise SystemExit(f"{filename}: expected exactly one responsive hero preload, found {len(preloads)}")
        preload = preloads[0]
        if preload.get("fetchpriority") != "high":
            raise SystemExit(f"{filename}: hero preload must retain high priority")
        if not preload.get("imagesrcset") or not preload.get("imagesizes"):
            raise SystemExit(f"{filename}: responsive preload requires imagesrcset and imagesizes")
        if identity not in hero.get("src", "") or not hero.get("srcset") or not hero.get("sizes"):
            raise SystemExit(f"{filename}: responsive hero image markup is incomplete")
        widths = tuple(int(value) for value in re.findall(r"=w(\d+)\s+(\d+)w", hero["srcset"]) if value[0] == value[1])
        if widths != expected["srcset_widths"]:
            raise SystemExit(f"{filename}: responsive srcset candidates changed: {widths}")
        if preload.get("href") != hero.get("src"):
            raise SystemExit(f"{filename}: preload href and rendered hero src no longer match")

print(f"PASS: all {len(PAGES)} monitored post pages preserve their current LCP image priority strategy.")
