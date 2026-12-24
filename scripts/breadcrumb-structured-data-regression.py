#!/usr/bin/env python3
"""Strict BreadcrumbList regression checks for generated post pages."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://alamingazi533.github.io"


class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.blocks = []
        self.current = None
        self.canonical = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and (a.get("type") or "").lower() == "application/ld+json":
            self.current = []
        if tag == "link" and "canonical" in (a.get("rel") or "").lower().split():
            self.canonical.append(a.get("href", ""))
    def handle_endtag(self, tag):
        if tag == "script" and self.current is not None:
            self.blocks.append("".join(self.current))
            self.current = None
    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)


def find_type(value, wanted):
    if isinstance(value, list):
        for item in value:
            found = find_type(item, wanted)
            if found:
                return found
    elif isinstance(value, dict):
        kind = value.get("@type")
        if kind == wanted or (isinstance(kind, list) and wanted in kind):
            return value
        return find_type(value.get("@graph", []), wanted)
    return None


def main():
    pages = sorted((ROOT / "p").glob("*.html"))
    errors = []
    for page in pages:
        parser = Parser()
        parser.feed(page.read_text(encoding="utf-8"))
        values = []
        for raw in parser.blocks:
            try:
                values.append(json.loads(raw))
            except ValueError as exc:
                errors.append(f"{page}: invalid JSON-LD: {exc}")
        crumbs = [find_type(v, "BreadcrumbList") for v in values]
        crumbs = [v for v in crumbs if v]
        if len(crumbs) != 1:
            errors.append(f"{page}: expected exactly one BreadcrumbList, found {len(crumbs)}")
            continue
        items = crumbs[0].get("itemListElement")
        if not isinstance(items, list) or len(items) < 3:
            errors.append(f"{page}: BreadcrumbList must contain Home, Category, Post")
            continue
        positions = [x.get("position") for x in items if isinstance(x, dict)]
        if positions != list(range(1, len(items) + 1)):
            errors.append(f"{page}: breadcrumb positions are not contiguous")
        first = items[0]
        last = items[-1]
        if first.get("name") not in {"Home", "হোম"} or first.get("item") != ORIGIN + "/":
            errors.append(f"{page}: invalid Home breadcrumb")
        expected = ORIGIN + "/" + page.relative_to(ROOT).as_posix()
        if last.get("item") != expected:
            errors.append(f"{page}: final breadcrumb URL does not match page canonical")
        if parser.canonical != [expected]:
            errors.append(f"{page}: canonical is missing, duplicated, or mismatched")
        blog = next((find_type(v, "BlogPosting") for v in values if find_type(v, "BlogPosting")), None)
        if not blog or last.get("name") != blog.get("headline"):
            errors.append(f"{page}: final breadcrumb name does not match BlogPosting headline")
        if (page.read_text(encoding="utf-8").lower().find('<html lang="en"') >= 0):
            if len(items) != 3 or items[1].get("name") != "English Articles" or items[1].get("item") != ORIGIN + "/en.html":
                errors.append(f"{page}: English breadcrumb must be Home > English Articles > Post")
    print(f"BreadcrumbList regression: {len(pages)} generated posts checked.")
    if errors:
        print(f"FAIL: {len(errors)} issue(s)")
        for error in errors:
            print("  " + error)
        return 1
    print("PASS: every post has one valid BreadcrumbList with matching Home, category and canonical post URLs.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
