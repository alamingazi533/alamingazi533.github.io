#!/usr/bin/env python3
"""Report-only audit of local links across every checked-in HTML page."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import posixpath

SITE_ORIGIN = "https://alamingazi533.github.io"
ROOT = Path(".").resolve()
SKIP_DIRS = {".git", "node_modules", "_site"}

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

pages = sorted(
    path for path in Path(".").rglob("*.html")
    if path.is_file() and not (set(path.parts) & SKIP_DIRS)
)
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
        if parts.scheme not in {"http", "https"} or (parts.hostname or "").lower() != "alamingazi533.github.io":
            continue

        raw_path = unquote(parts.path).lstrip("/")
        is_directory_url = parts.path.endswith("/") and bool(raw_path)
        if not raw_path:
            raw_path = "index.html"
        normalized = posixpath.normpath(raw_path)
        if normalized == ".":
            normalized = "index.html"
        if normalized.startswith("../"):
            continue

        target = ROOT / normalized
        if is_directory_url or target.is_dir():
            target = target / "index.html"

        checked += 1
        if not target.is_file():
            missing.append((page.as_posix(), href, normalized))

print(f"HTML pages audited: {len(pages)}")
print(f"Internal page links checked: {checked}")
print(f"Potential missing local targets: {len(missing)} (report only; dynamic routes may be intentional)")
for source, href, target in missing[:100]:
    print(f"  {source}: {href} -> {target}")
if len(missing) > 100:
    print(f"  ... and {len(missing) - 100} more")
