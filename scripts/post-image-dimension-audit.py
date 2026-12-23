#!/usr/bin/env python3
"""Report intrinsic dimensions for post images missing width/height; never edits pages."""
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from io import BytesIO
import urllib.request
import re

BASE = "https://alamingazi533.github.io/"
ROOT = Path(".")
class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items = []
    def handle_starttag(self, tag, attrs):
        if tag.lower() == "img":
            a = dict(attrs)
            if not (a.get("width") and a.get("height")):
                src = a.get("src") or a.get("data-src") or a.get("data-drv")
                if src:
                    self.items.append(src.strip())

def dimensions(src):
    from PIL import Image
    from urllib.parse import urlparse
    parsed = urlparse(src)
    try:
        if parsed.scheme in ("http", "https"):
            req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0 image-dimension-audit"})
            with urllib.request.urlopen(req, timeout=15) as response:
                data = response.read(12 * 1024 * 1024 + 1)
            if len(data) > 12 * 1024 * 1024:
                return (src, None, "over-12MiB")
            im = Image.open(BytesIO(data))
        else:
            path = (ROOT / parsed.path.lstrip("/")).resolve()
            if not path.is_file() or ROOT.resolve() not in path.parents:
                return (src, None, "local-file-not-found")
            im = Image.open(path)
        return (src, im.size, "ok")
    except Exception as exc:
        return (src, None, type(exc).__name__ + ": " + str(exc)[:100])

def main():
    found = []
    for page in sorted(Path("p").glob("*.html")):
        parser = Images()
        parser.feed(page.read_text(encoding="utf-8"))
        found.extend((page.as_posix(), src) for src in parser.items)
    unique = sorted({src for _, src in found})
    print(f"Post image occurrences missing dimensions: {len(found)}")
    print(f"Unique source URLs: {len(unique)}")
    results = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(dimensions, src) for src in unique]
        for future in as_completed(futures):
            src, size, status = future.result()
            results[src] = (size, status)
    ok = sum(1 for size, status in results.values() if size and status == "ok")
    print(f"Intrinsic dimensions resolved: {ok}/{len(unique)}")
    for page, src in found:
        size, status = results[src]
        if size:
            print(f"OK\t{size[0]}\t{size[1]}\t{page}\t{src}")
        else:
            print(f"UNRESOLVED\t{status}\t{page}\t{src}")
if __name__ == "__main__":
    main()
