#!/usr/bin/env python3
"""Report-only static inventory of script tags and Subresource Integrity.

Same-origin first-party scripts are listed separately: SRI is primarily useful
for externally hosted resources, while same-origin assets are protected by the
site's own deployment and should not receive brittle fixed hashes by default.
This inventory does not execute scripts or inspect runtime-created script tags.
"""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import re

ROOT = Path(__file__).resolve().parents[1]
HOST = "alamingazi533.github.io"
SKIP = {".git", "node_modules", "_site"}


class ScriptParser(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag != "script":
            return
        a = dict(attrs)
        src = (a.get("src") or "").strip()
        if src:
            self.scripts.append({
                "src": src,
                "integrity": (a.get("integrity") or "").strip(),
                "crossorigin": (a.get("crossorigin") or "").strip(),
            })


def main():
    pages = sorted(
        p for p in ROOT.rglob("*.html")
        if p.is_file() and not (set(p.relative_to(ROOT).parts) & SKIP)
    )
    first_party = []
    external = []
    for page in pages:
        parser = ScriptParser(page)
        try:
            parser.feed(page.read_text(encoding="utf-8"))
        except (OSError, UnicodeError) as exc:
            print(f"READ_ERROR {page.relative_to(ROOT)}: {exc}")
            continue
        for item in parser.scripts:
            src = item["src"]
            if src.startswith(("/", "./", "../")) or not urlsplit(src).scheme:
                first_party.append((page, item))
                continue
            host = (urlsplit(src).hostname or "").lower()
            if host == HOST:
                first_party.append((page, item))
            else:
                external.append((page, item))

    unique_external = sorted({item["src"] for _, item in external})
    missing_integrity = [(page, item) for page, item in external if not item["integrity"]]
    print(f"HTML pages scanned: {len(pages)}")
    print(f"First-party script references: {len(first_party)} (SRI not automatically required)")
    print(f"Third-party script references: {len(external)}")
    print(f"Unique third-party script URLs: {len(unique_external)}")
    print(f"Third-party script references without integrity: {len(missing_integrity)}")
    for url in unique_external:
        print(f"  THIRD_PARTY {url}")
    for page, item in missing_integrity[:100]:
        print(f"  NO_SRI {page.relative_to(ROOT)}: {item['src']}")
    print("Scope limitation: static HTML only; runtime-created scripts, Apps Script backend, HTTP response headers, and live penetration testing are not covered.")
    print("Report only: no third-party service or site functionality was disabled.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
