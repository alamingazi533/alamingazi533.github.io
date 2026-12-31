#!/usr/bin/env python3
"""Report-only audit of post BreadcrumbList coverage and orphaned post pages.

A post is considered orphaned only when no checked-in HTML page contains a
static same-site link resolving to its generated /p/*.html URL. Sitemap
discovery is deliberately not counted as an internal link. Explicit noindex
posts are excluded from orphan analysis because they are intentionally not
search-index landing pages. No files are changed.
"""
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import json
import re

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://alamingazi533.github.io"
SKIP = {".git", "node_modules", "_site"}


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.jsonld = []
        self.current = None
        self.links = []
        self.noindex = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and (a.get("name") or "").strip().lower() == "robots":
            directives = {
                item.strip().lower()
                for item in (a.get("content") or "").split(",")
                if item.strip()
            }
            if "noindex" in directives:
                self.noindex = True
        if tag == "script" and (a.get("type") or "").lower() == "application/ld+json":
            self.current = []
        if tag in {"a", "area"} and a.get("href"):
            self.links.append(a["href"].strip())

    def handle_endtag(self, tag):
        if tag == "script" and self.current is not None:
            self.jsonld.append("".join(self.current))
            self.current = None

    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)


def has_breadcrumb(value):
    if isinstance(value, list):
        return any(has_breadcrumb(item) for item in value)
    if not isinstance(value, dict):
        return False
    kind = value.get("@type", [])
    if kind == "BreadcrumbList" or (
        isinstance(kind, list) and "BreadcrumbList" in kind
    ):
        return True
    return has_breadcrumb(value.get("@graph", []))


def resolve_post_target(source, href, known_posts):
    absolute = urljoin(ORIGIN + "/" + source.relative_to(ROOT).as_posix(), href)
    parts = urlsplit(absolute)
    if parts.scheme not in {"http", "https"} or (parts.hostname or "").lower() != "alamingazi533.github.io":
        return None
    path = unquote(parts.path).lstrip("/")
    if not re.fullmatch(r"p/[^/]+\.html", path, re.I):
        return None
    target = (ROOT / path).resolve()
    try:
        target.relative_to(ROOT)
    except ValueError:
        return None
    return target if target in known_posts else None


def main():
    posts = sorted((ROOT / "p").glob("*.html"))
    known = {p.resolve() for p in posts}
    html_pages = sorted(
        p for p in ROOT.rglob("*.html")
        if p.is_file() and not (set(p.relative_to(ROOT).parts) & SKIP)
    )
    inbound_sources = defaultdict(set)
    breadcrumb_missing = []
    noindex_posts = set()
    parse_errors = []

    for page in html_pages:
        parser = PageParser()
        try:
            parser.feed(page.read_text(encoding="utf-8"))
        except (OSError, UnicodeError) as exc:
            parse_errors.append(f"{page.relative_to(ROOT)}: {exc}")
            continue

        if page.resolve() in known and parser.noindex:
            noindex_posts.add(page.resolve())

        for raw in parser.jsonld:
            try:
                data = json.loads(raw)
            except (TypeError, ValueError):
                continue
            if has_breadcrumb(data):
                break
        else:
            if page.resolve() in known:
                breadcrumb_missing.append(page.relative_to(ROOT).as_posix())

        for href in parser.links:
            if not href or href.startswith("#"):
                continue
            target = resolve_post_target(page, href, known)
            if target and target != page.resolve():
                inbound_sources[target].add(page.relative_to(ROOT).as_posix())

    indexable_posts = [p for p in posts if p.resolve() not in noindex_posts]
    orphaned = [
        p.relative_to(ROOT).as_posix()
        for p in indexable_posts
        if not inbound_sources[p.resolve()]
    ]
    linked = len(indexable_posts) - len(orphaned)
    print(f"Generated post pages: {len(posts)}")
    print(f"Indexable post pages (no explicit noindex): {len(indexable_posts)}")
    print(f"Explicit noindex posts excluded from orphan analysis: {len(noindex_posts)}")
    print(f"HTML pages scanned for static internal links: {len(html_pages)}")
    print(f"Posts with BreadcrumbList JSON-LD: {len(posts) - len(breadcrumb_missing)}/{len(posts)}")
    print(f"Posts missing BreadcrumbList JSON-LD: {len(breadcrumb_missing)}")
    for path in breadcrumb_missing[:100]:
        print(f"  BREADCRUMB_MISSING {path}")
    print(f"Indexable posts with at least one inbound static HTML link: {linked}/{len(indexable_posts)}")
    print(f"Potential orphan indexable posts (zero inbound static HTML links): {len(orphaned)}")
    for path in orphaned[:100]:
        print(f"  ORPHAN_CANDIDATE {path}")
    print("Note: sitemap inclusion, JavaScript-generated links, search results, and external links are not counted as inbound static HTML links.")
    print("Report only: no post, URL, metadata, or published content was changed.")
    if parse_errors:
        print(f"HTML read errors: {len(parse_errors)}")
        for item in parse_errors[:20]:
            print("  READ_ERROR " + item)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
