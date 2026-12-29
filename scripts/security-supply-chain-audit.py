#!/usr/bin/env python3
"""Report-only inventory of static and literal runtime third-party scripts.

Scans HTML script src attributes and common JavaScript loader patterns:
__scheduleSiteVendor(), loadExternalScriptOnce(), literal script.src assignments,
and literal dynamic import() URLs. It does not execute the site or resolve
computed URLs, vendor-created child scripts, Apps Script responses, or network
traffic; those require browser/runtime instrumentation.
"""
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import re

ROOT = Path(__file__).resolve().parents[1]
HOST = "alamingazi533.github.io"
SKIP = {".git", "node_modules", "_site"}
RUNTIME_PATTERNS = (
    ("scheduled-vendor", re.compile(r"""__scheduleSiteVendor\s*\(\s*['"]([^'"]+)['"]""")),
    ("script-loader-call", re.compile(r"""loadExternalScriptOnce\s*\(\s*['"]([^'"]+)['"]""")),
    ("literal-script-src", re.compile(r"""\.src\s*=\s*['"](https?://[^'"]+)['"]""")),
    ("dynamic-import", re.compile(r"""\bimport\s*\(\s*['"](https?://[^'"]+)['"]\s*\)""")),
)


class ScriptParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() != "script":
            return
        attrs = dict(attrs)
        src = (attrs.get("src") or "").strip()
        if src:
            self.scripts.append((src, (attrs.get("integrity") or "").strip()))


def is_external(url):
    parts = urlsplit(url)
    return parts.scheme.lower() in {"http", "https"} and bool(parts.netloc) and (parts.hostname or "").lower() != HOST


def classify(url):
    host = (urlsplit(url).hostname or "").lower()
    if host == "pagead2.googlesyndication.com":
        return "Google AdSense — mutable ad/vendor runtime; do not pin"
    if host == "www.googletagmanager.com":
        return "Google Analytics / Google tag — mutable vendor runtime; do not pin"
    if host == "cdn.onesignal.com":
        return "OneSignal — vendor-managed SDK; do not pin"
    if host == "embed.tawk.to":
        return "Tawk.to — account-specific vendor runtime; do not pin"
    if "cdnjs.cloudflare.com" in host and any(x in url for x in ("/qrcodejs/1.0.0/", "/html2canvas/1.4.1/", "/jspdf/2.5.1/")):
        return "Version-pinned library — SRI feasible after verifying exact CDN bytes"
    if "cdn.jsdelivr.net" in host and "@countrystatecity/countries-browser@" in url:
        return "Version-pinned ESM import — import() has no integrity attribute; prefer vendoring or static module strategy"
    return "External script — manual vendor and update-policy review required"


def runtime_has_sri(source, kind, match):
    """Return whether a literal shared-loader call supplies a valid SRI argument."""
    if kind != "script-loader-call":
        return False
    # RUNTIME_PATTERNS[1] starts its match at the URL argument, not at the
    # function name. Find the enclosing call first; parsing from match.start()
    # made valid loader SRI invisible to the inventory.
    call_start = source.rfind("loadExternalScriptOnce", 0, match.start() + 1)
    if call_start < 0:
        return False
    call_source = source[call_start:match.end() + 512]
    call = re.match(
        r"""loadExternalScriptOnce\s*\(\s*(['"])(https?://[^'"]+)\1\s*,\s*(['"])[^'"]*\3\s*,\s*(['"])(sha(?:256|384|512)-[^'"]+)\4\s*\)""",
        call_source,
        re.DOTALL
    )
    return bool(call and call.group(2) == match.group(1).strip())


def main():
    html_files = sorted(p for p in ROOT.rglob("*.html")
                        if p.is_file() and not (set(p.relative_to(ROOT).parts) & SKIP))
    js_files = sorted(p for pattern in ("*.js", "*.mjs")
                      for p in ROOT.rglob(pattern)
                      if p.is_file() and not (set(p.relative_to(ROOT).parts) & SKIP))

    entries = set()
    read_errors = []
    for path in html_files:
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError) as exc:
            read_errors.append((path, exc))
            continue
        parser = ScriptParser()
        parser.feed(source)
        for url, integrity in parser.scripts:
            if is_external(url):
                entries.add((path.as_posix(), url, "static-html-script", bool(integrity)))
        for kind, pattern in RUNTIME_PATTERNS:
            for match in pattern.finditer(source):
                url = match.group(1).strip()
                has_sri = runtime_has_sri(source, kind, match)
                if is_external(url):
                    entries.add((path.as_posix(), url, kind, has_sri))

    for path in js_files:
        try:
            source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError) as exc:
            read_errors.append((path, exc))
            continue
        for kind, pattern in RUNTIME_PATTERNS:
            for match in pattern.finditer(source):
                url = match.group(1).strip()
                has_sri = runtime_has_sri(source, kind, match)
                if is_external(url):
                    entries.add((path.as_posix(), url, kind, has_sri))

    by_url = defaultdict(list)
    for path, url, kind, has_sri in sorted(entries):
        by_url[url].append((path, kind, has_sri))

    static = [e for e in entries if e[2] == "static-html-script"]
    runtime = [e for e in entries if e[2] != "static-html-script"]
    static_no_sri = [e for e in static if not e[3]]
    runtime_no_sri = [e for e in runtime if not e[3]]

    print(f"HTML pages scanned: {len(html_files)}")
    print(f"JavaScript source files scanned: {len(js_files)}")
    print(f"Static third-party script references: {len(static)}")
    print(f"Detected runtime third-party loader references: {len(runtime)}")
    print(f"Unique third-party script URLs: {len(by_url)}")
    print(f"Static script references without SRI: {len(static_no_sri)}")
    print(f"Runtime loader references without explicit SRI: {len(runtime_no_sri)}")
    for url in sorted(by_url):
        refs = by_url[url]
        kinds = sorted({kind for _, kind, _ in refs})
        locations = sorted({path for path, _, _ in refs})
        print(f"\nTHIRD_PARTY {url}")
        print(f"  ASSESSMENT {classify(url)}")
        print(f"  REFERENCES {len(refs)}; TYPES {', '.join(kinds)}; SOURCE_FILES {len(locations)}")
        for location in locations[:8]:
            print(f"  SOURCE {location}")
        if len(locations) > 8:
            print(f"  SOURCE ... and {len(locations) - 8} more")

    for path, exc in read_errors:
        print(f"READ_ERROR {path}: {exc}")
    print("\nSRI guidance: apply SRI only to immutable/version-pinned assets after independently verifying the exact bytes and CORS response. Do not hash-pin mutable AdSense, Google tag/Analytics, OneSignal, or Tawk.to vendor endpoints.")
    print("Dynamic import() cannot carry an integrity attribute; use a carefully reviewed vendored/static-module approach if integrity enforcement is required.")
    print("Limitations: static source and literal loader patterns only. This is not a browser network trace and cannot enumerate computed URLs, vendor-created child scripts, Apps Script-generated HTML, or scripts injected by remote services.")
    print("Report only: no site runtime, vendor configuration, or user data was changed.")
    return 1 if read_errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
