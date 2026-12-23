#!/usr/bin/env python3
"""Report whole-site SEO metadata coverage without changing published pages."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

EXCLUDED = {".git", "node_modules", "_site"}
ROOT = Path(__file__).resolve().parents[1]

class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title = []
        self.in_title = False
        self.h1_count = 0
        self.lang = ""
        self.viewport = False
        self.description = []
        self.canonical = []
        self.og_title = []
        self.og_description = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.lang = (attrs.get("lang") or "").strip()
        elif tag == "title":
            self.in_title = True
        elif tag == "h1":
            self.h1_count += 1
        elif tag == "meta":
            name = (attrs.get("name") or "").lower()
            prop = (attrs.get("property") or "").lower()
            if name == "viewport":
                self.viewport = True
            elif name == "description":
                self.description.append((attrs.get("content") or "").strip())
            elif prop == "og:title":
                self.og_title.append((attrs.get("content") or "").strip())
            elif prop == "og:description":
                self.og_description.append((attrs.get("content") or "").strip())
        elif tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
            self.canonical.append((attrs.get("href") or "").strip())

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title.append(data)

pages = sorted(
    path for path in ROOT.rglob("*.html")
    if not any(part in EXCLUDED for part in path.relative_to(ROOT).parts)
)
issues = Counter()
examples = {}
for page in pages:
    parser = Metadata()
    try:
        parser.feed(page.read_text(encoding="utf-8"))
    except (OSError, UnicodeError) as exc:
        issues["unreadable HTML"] += 1
        examples.setdefault("unreadable HTML", []).append(f"{page.relative_to(ROOT)}: {exc}")
        continue

    title = " ".join("".join(parser.title).split())
    description = next((x for x in parser.description if x), "")
    checks = {
        "missing title": bool(title),
        "missing meta description": bool(description),
        "short meta description (<50 chars)": len(description) >= 50,
        "missing canonical": bool(parser.canonical),
        "missing Open Graph title": bool(parser.og_title and parser.og_title[0]),
        "missing Open Graph description": bool(parser.og_description and parser.og_description[0]),
        "missing H1": parser.h1_count > 0,
        "multiple H1 elements": parser.h1_count <= 1,
        "missing html lang": bool(parser.lang),
        "missing viewport": parser.viewport,
    }
    for issue, passed in checks.items():
        if not passed:
            issues[issue] += 1
            examples.setdefault(issue, []).append(str(page.relative_to(ROOT)))

print(f"Whole-site SEO metadata audit: {len(pages)} HTML pages")
for issue, count in sorted(issues.items()):
    print(f"{issue}: {count} page(s)")
    for page in examples[issue][:8]:
        print(f"  {page}")
if not issues:
    print("No metadata coverage gaps detected.")
print("Report only: existing pages and content were not modified.")
