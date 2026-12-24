#!/usr/bin/env python3
"""Report meta descriptions cut inside a word, using each post's first paragraph.

The audit is report-only. It compares decoded HTML text (not serialized markup)
with the first article paragraph and checks social/structured metadata parity.
It never edits or rejects published pages.
"""
from html.parser import HTMLParser
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]


def normalize(value):
    return " ".join((value or "").split())


class PostParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lang = ""
        self.meta_descriptions = []
        self.og_descriptions = []
        self.twitter_descriptions = []
        self.jsonld_blocks = []
        self._jsonld = None
        self._article_depth = 0
        self._paragraph_depth = 0
        self._first_paragraph_parts = []
        self._first_paragraph_done = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.lang = attrs.get("lang", "")
        elif tag == "meta":
            name = (attrs.get("name") or "").lower()
            prop = (attrs.get("property") or "").lower()
            content = attrs.get("content", "")
            if name == "description":
                self.meta_descriptions.append(content)
            elif prop == "og:description":
                self.og_descriptions.append(content)
            elif name == "twitter:description":
                self.twitter_descriptions.append(content)
        elif tag == "article":
            self._article_depth += 1
        elif tag == "p" and self._article_depth and not self._first_paragraph_done:
            self._paragraph_depth += 1
        elif tag == "script" and (attrs.get("type") or "").lower() == "application/ld+json":
            self._jsonld = []

    def handle_endtag(self, tag):
        if tag == "p" and self._paragraph_depth:
            self._paragraph_depth -= 1
            if not self._paragraph_depth:
                self._first_paragraph_done = True
        elif tag == "article" and self._article_depth:
            self._article_depth -= 1
        elif tag == "script" and self._jsonld is not None:
            self.jsonld_blocks.append("".join(self._jsonld))
            self._jsonld = None

    def handle_data(self, data):
        if self._paragraph_depth:
            self._first_paragraph_parts.append(data)
        if self._jsonld is not None:
            self._jsonld.append(data)

    @property
    def first_paragraph(self):
        return normalize("".join(self._first_paragraph_parts))

    def blogposting_descriptions(self):
        found = []

        def walk(value):
            if isinstance(value, list):
                for item in value:
                    walk(item)
            elif isinstance(value, dict):
                kind = value.get("@type", [])
                if kind == "BlogPosting" or (isinstance(kind, list) and "BlogPosting" in kind):
                    if value.get("description"):
                        found.append(normalize(str(value["description"])))
                walk(value.get("@graph", []))

        for raw in self.jsonld_blocks:
            try:
                walk(json.loads(raw))
            except (TypeError, ValueError):
                continue
        return found


def cuts_inside_word(description, source_paragraph):
    """True only when description is a literal prefix ending mid-token."""
    if not description or len(source_paragraph) <= len(description):
        return False
    if not source_paragraph.startswith(description):
        return False
    return description[-1].isalnum() and source_paragraph[len(description)].isalnum()


def inspect_html(source):
    parser = PostParser()
    parser.feed(source)
    descriptions = [normalize(x) for x in parser.meta_descriptions]
    description = descriptions[0] if len(descriptions) == 1 else ""
    candidates = []
    if len(descriptions) == 1 and cuts_inside_word(description, parser.first_paragraph):
        candidates.append({
            "lang": parser.lang or "unknown",
            "description": description,
            "next_char": parser.first_paragraph[len(description)],
            "decoded_length": len(description),
        })

    parity = {}
    for label, values in (
        ("og:description", parser.og_descriptions),
        ("twitter:description", parser.twitter_descriptions),
        ("BlogPosting.description", parser.blogposting_descriptions()),
    ):
        normalized = [normalize(x) for x in values]
        if len(normalized) != 1 or (description and normalized[0] != description):
            parity[label] = {"count": len(normalized), "matches_meta": bool(description and len(normalized) == 1 and normalized[0] == description)}
    return parser, candidates, parity


def run_self_tests():
    cases = [
        ("English partial word", '<html lang="en"><head><meta name="description" content="Pages are hijac"><meta property="og:description" content="Pages are hijac"><meta name="twitter:description" content="Pages are hijac"><script type="application/ld+json">{"@type":"BlogPosting","description":"Pages are hijac"}</script></head><article><p>Pages are hijacked or damaged.</p></article></html>', True),
        ("Bangla HTML entities", '<html lang="bn"><head><meta name="description" content="আমরা we&#39;ll start r"><meta property="og:description" content="আমরা we&#39;ll start r"><meta name="twitter:description" content="আমরা we&#39;ll start r"><script type="application/ld+json">{"@type":"BlogPosting","description":"আমরা we\'ll start r"}</script></head><article><p>আমরা we&#39;ll start removing older items.</p></article></html>', True),
        ("Complete word boundary", '<html lang="en"><head><meta name="description" content="Pages are hijacked"><meta property="og:description" content="Pages are hijacked"><meta name="twitter:description" content="Pages are hijacked"><script type="application/ld+json">{"@type":"BlogPosting","description":"Pages are hijacked"}</script></head><article><p>Pages are hijacked or damaged.</p></article></html>', False),
    ]
    for name, source, expected in cases:
        _, candidates, parity = inspect_html(source)
        actual = bool(candidates)
        if actual != expected:
            raise SystemExit(f"SELF-TEST FAIL: {name}: expected candidate={expected}, got {actual}")
        if parity:
            raise SystemExit(f"SELF-TEST FAIL: {name}: metadata parity mismatch: {parity}")
    print(f"PASS: {len(cases)} meta-description truncation fixtures (English, Bangla entities, safe word boundary).")
    return 0


def main():
    if "--self-test" in sys.argv:
        return run_self_tests()

    pages = sorted((ROOT / "p").glob("*.html"))
    candidates = []
    missing = []
    duplicate = []
    parity_issues = []

    for page in pages:
        parser, page_candidates, parity = inspect_html(page.read_text(encoding="utf-8"))
        candidates.extend((page.as_posix(), item) for item in page_candidates)
        if not parser.meta_descriptions:
            missing.append(page.as_posix())
        elif len(parser.meta_descriptions) != 1:
            duplicate.append((page.as_posix(), len(parser.meta_descriptions)))
        for field, detail in parity.items():
            parity_issues.append((page.as_posix(), field, detail))

    print(f"Meta-description source-prefix audit: {len(pages)} generated post pages scanned.")
    print(f"Potential mid-word truncations: {len(candidates)}")
    print(f"Missing descriptions: {len(missing)}; duplicate description tags: {len(duplicate)}")
    print(f"Social/BlogPosting description parity findings: {len(parity_issues)}")
    if candidates:
        print("Potentially clipped descriptions (report-only; verified against first article paragraph):")
        for path, item in candidates:
            print(f"  {path} [{item['lang']}] ({item['decoded_length']} decoded characters; next='{item['next_char']}'): ...{item['description'][-72:]}")
    if missing:
        print("Missing description examples:")
        for path in missing[:20]:
            print(f"  {path}")
    if duplicate:
        print("Duplicate description examples:")
        for path, count in duplicate[:20]:
            print(f"  {path}: {count} tags")
    if parity_issues:
        print("Metadata parity examples:")
        for path, field, detail in parity_issues[:20]:
            print(f"  {path}: {field} ({detail})")
    print("REPORT ONLY: no files, posts, URLs, services, or metadata were modified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
