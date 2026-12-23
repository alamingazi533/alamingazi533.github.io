#!/usr/bin/env python3
"""Report-only local URL, fragment, and asset audit for checked-in HTML."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import posixpath

SITE_ORIGIN = "https://alamingazi533.github.io"
ROOT = Path(__file__).resolve().parents[1]
SKIP_DIRS = {".git", "node_modules", "_site"}
PAGE_TAGS = {"a", "area"}
ASSET_ATTRS = {("img", "src"), ("script", "src"), ("source", "src"),
               ("video", "poster"), ("link", "href")}


class LinkParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.add(a["id"])
        if tag == "a" and a.get("name"):
            self.ids.add(a["name"])
        if tag in PAGE_TAGS and a.get("href"):
            self.links.append((tag, "href", a["href"].strip()))
        elif (tag, "src") in ASSET_ATTRS and a.get("src"):
            self.links.append((tag, "src", a["src"].strip()))
        elif tag == "video" and a.get("poster"):
            self.links.append((tag, "poster", a["poster"].strip()))
        elif tag == "link" and a.get("href"):
            rel = set((a.get("rel") or "").lower().split())
            if rel & {"stylesheet", "icon", "manifest", "preload", "modulepreload"}:
                self.links.append((tag, "href", a["href"].strip()))


pages = sorted(
    path for path in ROOT.rglob("*.html")
    if path.is_file() and not (set(path.relative_to(ROOT).parts) & SKIP_DIRS)
)
parsed = {}
for page in pages:
    parser = LinkParser()
    try:
        parser.feed(page.read_text(encoding="utf-8"))
        parsed[page.resolve()] = parser
    except (OSError, UnicodeError) as exc:
        print(f"Could not read {page.relative_to(ROOT)}: {exc}")

missing_pages = []
missing_assets = []
missing_fragments = []
checked_pages = checked_assets = checked_fragments = 0


def local_target(source, raw):
    absolute = urljoin(SITE_ORIGIN + "/" + source.relative_to(ROOT).as_posix(), raw)
    parts = urlsplit(absolute)
    if parts.scheme not in {"http", "https"}:
        return None
    if (parts.hostname or "").lower() != "alamingazi533.github.io":
        return None
    raw_path = unquote(parts.path).lstrip("/")
    is_directory = parts.path.endswith("/") and bool(raw_path)
    if not raw_path:
        raw_path = "index.html"
    normalized = posixpath.normpath(raw_path)
    if normalized in {"", "."}:
        normalized = "index.html"
    if normalized.startswith("../"):
        return None
    target = (ROOT / normalized).resolve()
    try:
        target.relative_to(ROOT)
    except ValueError:
        return None
    if is_directory or target.is_dir():
        target = target / "index.html"
    return target, parts.fragment


for page in pages:
    source_parser = parsed.get(page.resolve())
    if not source_parser:
        continue
    for tag, attr, raw in source_parser.links:
        value = (raw or "").strip()
        if not value or value.startswith("#") and not value[1:]:
            continue
        if value.startswith("#"):
            target = page.resolve()
            fragment = value[1:]
            checked_fragments += 1
            if fragment and fragment not in source_parser.ids:
                missing_fragments.append((page.relative_to(ROOT).as_posix(), value))
            continue
        if value.lower().startswith(("mailto:", "tel:", "javascript:", "data:", "blob:")):
            continue
        resolved = local_target(page, value)
        if not resolved:
            continue
        target, fragment = resolved
        if tag in PAGE_TAGS:
            checked_pages += 1
            if not target.is_file():
                missing_pages.append((page.relative_to(ROOT).as_posix(), value, target.relative_to(ROOT).as_posix()))
                continue
            if fragment:
                checked_fragments += 1
                target_parser = parsed.get(target.resolve())
                if target_parser is None and target.suffix.lower() == ".html":
                    target_parser = LinkParser()
                    try:
                        target_parser.feed(target.read_text(encoding="utf-8"))
                        parsed[target.resolve()] = target_parser
                    except (OSError, UnicodeError):
                        target_parser = None
                if target_parser and fragment not in target_parser.ids:
                    missing_fragments.append((page.relative_to(ROOT).as_posix(), value))
        else:
            checked_assets += 1
            if not target.is_file():
                missing_assets.append((page.relative_to(ROOT).as_posix(), value, target.relative_to(ROOT).as_posix()))

print(f"HTML pages audited: {len(pages)}")
print(f"Internal page links checked: {checked_pages}")
print(f"Local asset references checked: {checked_assets}")
print(f"Anchor fragments checked: {checked_fragments}")
print(f"Potential missing local page targets: {len(missing_pages)} (report only; dynamic/retired routes need manual mapping)")
for source, href, target in missing_pages[:100]:
    print(f"  PAGE {source}: {href} -> {target}")
print(f"Potential missing local assets: {len(missing_assets)}")
for source, href, target in missing_assets[:60]:
    print(f"  ASSET {source}: {href} -> {target}")
print(f"Potential missing anchor targets: {len(missing_fragments)}")
for source, href in missing_fragments[:60]:
    print(f"  FRAGMENT {source}: {href}")
print("Report only: no links, files, or published content were changed.")
