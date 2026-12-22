#!/usr/bin/env python3
"""Report-only audit of local page links; it never changes site files."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import posixpath

SITE_ORIGIN = "https://alamingazi533.github.io"
ROOT = Path(".").resolve()

class LinkParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag not in {"a", "area"}:
            return
        href = dict(attrs).get("href")
        if href:
            self.links.append(href.strip())

pages = [Path("index.html"), Path("admin.html"), Path("en.html")]
pages += sorted(Path(".").glob("*.html"))
pages += sorted(Path("p").glob("*.html"))
pages = list(dict.fromkeys(p for p in pages if p.is_file()))
missing = []
checked = 0
for page in pages:
    parser = LinkParser()
    try:
        parser.feed(page.read_text(encoding="utf-8"))
    except (OSError, UnicodeError) as exc:
        print(f"Could not read {page}: {exc}")
        continue
    for href in parser.links:
        if not href or href.startswith("#"):
            continue
        absolute = urljoin(SITE_ORIGIN + "/" + page.as_posix(), href)
        parts = urlsplit(absolute)
        if parts.scheme not in {"http", "https"} or parts.netloc.lower() != "alamingazi533.github.io":
            continue
        raw_path = unquote(parts.path).lstrip("/")
        if not raw_path:
            raw_path = "index.html"
        elif parts.path.endswith("/"):
            raw_path += "index.html"
        normalized = posixpath.normpath(raw_path)
        if normalized.startswith("../"):
            continue
        checked += 1
        target = ROOT / normalized
        if not target.is_file():
            missing.append((page.as_posix(), href, normalized))

print(f"Internal page links checked: {checked}")
print(f"Potential missing local targets: {len(missing)} (report only; dynamic routes may be intentional)")
for source, href, target in missing[:100]:
    print(f"  {source}: {href} -> {target}")
if len(missing) > 100:
    print(f"  ... and {len(missing) - 100} more")
