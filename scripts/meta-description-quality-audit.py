#!/usr/bin/env python3
"""Report generated post meta descriptions that hit the suspected 150-char cap.

This is intentionally report-only: it does not edit pages or fail CI. HTMLParser
decodes character references before the length check, matching the source text
length rather than the longer escaped HTML representation.
"""
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SUSPECTED_CAP = 150


class HeadParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lang = ""
        self.descriptions = []
        self.in_head = True

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.lang = attrs.get("lang", "")
        elif tag == "meta" and attrs.get("name", "").lower() == "description":
            self.descriptions.append(attrs.get("content", ""))

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


def main():
    pages = sorted((ROOT / "p").glob("*.html"))
    candidates = []
    missing = []
    duplicate = []

    for page in pages:
        parser = HeadParser()
        parser.feed(page.read_text(encoding="utf-8"))
        if not parser.descriptions:
            missing.append(page.as_posix())
            continue
        if len(parser.descriptions) != 1:
            duplicate.append((page.as_posix(), len(parser.descriptions)))
            continue
        description = " ".join(parser.descriptions[0].split())
        if len(description) == SUSPECTED_CAP and description[-1:].isalnum():
            candidates.append((page.as_posix(), parser.lang or "unknown", description))

    print(f"Meta-description cap audit: {len(pages)} generated post pages scanned.")
    print(f"Descriptions at exactly {SUSPECTED_CAP} decoded characters: {len(candidates)}")
    print(f"Missing descriptions: {len(missing)}; duplicate description tags: {len(duplicate)}")
    if candidates:
        print("Potentially clipped descriptions (review-only; not automatically classified as errors):")
        for path, lang, description in candidates:
            print(f"  {path} [{lang}]: ...{description[-72:]}")
    if missing:
        print("Missing description examples:")
        for path in missing[:20]:
            print(f"  {path}")
    if duplicate:
        print("Duplicate description examples:")
        for path, count in duplicate[:20]:
            print(f"  {path}: {count} tags")
    print("REPORT ONLY: no files were modified and no existing page was rejected.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
