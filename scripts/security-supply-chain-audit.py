#!/usr/bin/env python3
"""Report-only static inventory of first- and third-party script loading.

Finds script src attributes plus common runtime loader URL patterns used by
the site's idle vendor scheduler and script.src assignments. It does not
execute JavaScript or claim to discover every computed/runtime URL.
"""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import re

ROOT = Path(__file__).resolve().parents[1]
HOST = "alamingazi533.github.io"
SKIP = {".git", "node_modules", "_site"}
URL_PATTERNS = (
    re.compile(r"""__scheduleSiteVendor\s*\(\s*['"]([^'"]+)['"]"""),
    re.compile(r"""\.src\s*=\s*['"](https?://[^'"]+)['"]"""),
)


class ScriptParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag != "script":
            return
        a = dict(attrs)
        src = (a.get("src") or "").strip()
        if src:
            self.scripts.append((src, (a.get("integrity") or "").strip(), "script-src"))


def is_first_party(src):
    parts = urlsplit(src)
    if src.startswith(("/", "./", "../")):
        return True
    if not parts.scheme and not parts.netloc:
        return True
    return (parts.hostname or "").lower() == HOST


def main():
    pages = sorted(
        p for p in ROOT.rglob("*.html")
        if p.is_file() and not (set(p.relative_to(ROOT).parts) & SKIP)
    )
    first_party = []
    external = []
    for page in pages:
        try:
            source = page.read_text(encoding="utf-8")
        except (OSError, UnicodeError) as exc:
            print(f"READ_ERROR {page.relative_to(ROOT)}: {exc}")
            continue
        parser = ScriptParser()
        parser.feed(source)
        found = {(src, integrity, kind) for src, integrity, kind in parser.scripts}
        for pattern in URL_PATTERNS:
            for match in pattern.finditer(source):
                found.add((match.group(1).strip(), "", "runtime-loader"))
        for src, integrity, kind in found:
            entry = (page, src, integrity, kind)
            (first_party if is_first_party(src) else external).append(entry)

    unique_external = sorted({src for _, src, _, _ in external})
    missing_integrity = [entry for entry in external if not entry[2]]
    print(f"HTML pages scanned: {len(pages)}")
    print(f"First-party script references: {len(first_party)}")
    print(f"Third-party script references (static and detected runtime loaders): {len(external)}")
    print(f"Unique third-party script URLs: {len(unique_external)}")
    print(f"Third-party references without SRI: {len(missing_integrity)}")
    for url in unique_external:
        print(f"  THIRD_PARTY {url}")
    for page, src, integrity, kind in missing_integrity[:120]:
        print(f"  NO_SRI [{kind}] {page.relative_to(ROOT)}: {src}")
    print("Scope limitation: static HTML and common literal URL patterns only; computed/runtime-created URLs, Apps Script backend, HTTP response headers, and live penetration testing are not covered.")
    print("First-party same-origin files are inventoried but are not assigned fixed SRI hashes automatically.")
    print("Report only: no third-party service or site functionality was disabled.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
