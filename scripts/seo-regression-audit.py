#!/usr/bin/env python3
"""Whole-site SEO regression checks and report-only duplicate-content scan.

Fails only on structural SEO regressions. Editorial suggestions and similarity
candidates are reported without changing any published page.
"""
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import json
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://alamingazi533.github.io"
EXCLUDED = {".git", "node_modules", "_site"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title_parts = []
        self.in_title = False
        self.description = []
        self.canonical = []
        self.lang = ""
        self.h1_count = 0
        self.hreflang = {}
        self.jsonld = []
        self.current_jsonld = None
        self.article_depth = 0
        self.article_text = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = (a.get("lang") or "").strip().lower()
        elif tag == "title":
            self.in_title = True
        elif tag == "h1":
            self.h1_count += 1
        elif tag == "article":
            self.article_depth += 1
        elif tag == "meta" and (a.get("name") or "").lower() == "description":
            self.description.append((a.get("content") or "").strip())
        elif tag == "link":
            rel = set((a.get("rel") or "").lower().split())
            if "canonical" in rel:
                self.canonical.append((a.get("href") or "").strip())
            if "alternate" in rel and a.get("hreflang") and a.get("href"):
                self.hreflang[a["hreflang"].lower()] = a["href"].strip()
        elif tag == "script" and (a.get("type") or "").lower() == "application/ld+json":
            self.current_jsonld = []

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        elif tag == "script" and self.current_jsonld is not None:
            self.jsonld.append("".join(self.current_jsonld))
            self.current_jsonld = None
        elif tag == "article" and self.article_depth:
            self.article_depth -= 1

    def handle_data(self, data):
        if self.in_title:
            self.title_parts.append(data)
        if self.current_jsonld is not None:
            self.current_jsonld.append(data)
        elif self.article_depth:
            self.article_text.append(data)

    @property
    def title(self):
        return " ".join("".join(self.title_parts).split())

    @property
    def article(self):
        return " ".join(" ".join(self.article_text).split())


def parse(path):
    p = Page()
    p.feed(path.read_text(encoding="utf-8"))
    return p


def page_url(path):
    return ORIGIN + "/" + path.relative_to(ROOT).as_posix()


def simhash(shingles):
    votes = [0] * 64
    for item in shingles:
        bitset = int.from_bytes(sha256(item.encode("utf-8")).digest()[:8], "big")
        for bit in range(64):
            votes[bit] += 1 if (bitset >> bit) & 1 else -1
    value = 0
    for bit, vote in enumerate(votes):
        if vote >= 0:
            value |= 1 << bit
    return value


def shingles(text, size=5):
    words = re.findall(r"\w+", text.lower(), flags=re.UNICODE)
    return {" ".join(words[i:i + size]) for i in range(max(0, len(words) - size + 1))}, len(words)


def hamming(a, b):
    return (a ^ b).bit_count()


def main():
    errors = []
    warnings = Counter()
    post_files = sorted((ROOT / "p").glob("*.html"))
    if not post_files:
        errors.append("No generated post pages found in p/")

    sitemap_path = ROOT / "sitemap.xml"
    if not sitemap_path.is_file():
        errors.append("sitemap.xml is missing")
        sitemap_urls = []
    else:
        try:
            root = ET.parse(sitemap_path).getroot()
            sitemap_urls = [
                node.text.strip()
                for node in root.iter()
                if node.tag.rsplit("}", 1)[-1] == "loc" and node.text and node.text.strip()
            ]
        except ET.ParseError as exc:
            errors.append(f"sitemap.xml is invalid XML: {exc}")
            sitemap_urls = []

    duplicate_sitemap_urls = [u for u, n in Counter(sitemap_urls).items() if n > 1]
    if duplicate_sitemap_urls:
        errors.append(f"Sitemap contains {len(duplicate_sitemap_urls)} duplicate URL(s)")

    sitemap_post_urls = {
        u for u in sitemap_urls
        if re.search(r"/p/[^/]+\.html(?:[?#].*)?$", u, re.I)
    }
    # A generated post explicitly marked noindex is intentionally excluded from
    # sitemap coverage; it remains available by direct URL but is not an SEO landing page.
    indexable_post_files = [
        path for path in post_files
        if not re.search(
            r'<meta\s+name=["\']robots["\']\s+content=["\'][^"\']*\bnoindex\b',
            path.read_text(encoding="utf-8"),
            flags=re.I,
        )
    ]
    expected_post_urls = {page_url(p) for p in indexable_post_files}
    missing_from_sitemap = sorted(expected_post_urls - sitemap_post_urls)
    stale_in_sitemap = sorted(sitemap_post_urls - expected_post_urls)
    if missing_from_sitemap:
        errors.append(f"{len(missing_from_sitemap)} generated post URL(s) are missing from sitemap")
    if stale_in_sitemap:
        errors.append(f"{len(stale_in_sitemap)} sitemap post URL(s) have no matching checked-in page")

    parsed_posts = []
    title_counts = Counter()
    description_counts = Counter()
    canonical_seen = {}
    for path in post_files:
        try:
            p = parse(path)
        except Exception as exc:
            errors.append(f"Could not parse {path.relative_to(ROOT)}: {exc}")
            continue
        url = page_url(path)
        title_counts[p.title.casefold()] += 1
        description = next((x for x in p.description if x), "")
        if description:
            description_counts[description.casefold()] += 1

        if not p.title:
            errors.append(f"{path.relative_to(ROOT)}: missing title")
        if not p.lang:
            errors.append(f"{path.relative_to(ROOT)}: missing html lang")
        if len(p.description) != 1 or not description:
            errors.append(f"{path.relative_to(ROOT)}: missing or duplicate meta description")
        elif not 50 <= len(description) <= 200:
            errors.append(f"{path.relative_to(ROOT)}: meta description length {len(description)} outside 50–200")
        if len(p.canonical) != 1 or p.canonical[0] != url:
            errors.append(f"{path.relative_to(ROOT)}: canonical missing, duplicated, or mismatched")
        if p.canonical:
            canonical_seen.setdefault(p.canonical[0], []).append(path.as_posix())
        if p.h1_count != 1:
            warnings["post pages without exactly one H1"] += 1

        blogposting = False
        for raw in p.jsonld:
            try:
                data = json.loads(raw)
            except Exception:
                errors.append(f"{path.relative_to(ROOT)}: invalid JSON-LD")
                continue
            values = data if isinstance(data, list) else [data]
            for value in values:
                if isinstance(value, dict):
                    types = value.get("@type", [])
                    if types == "BlogPosting" or (isinstance(types, list) and "BlogPosting" in types):
                        blogposting = True
        if not blogposting:
            errors.append(f"{path.relative_to(ROOT)}: missing valid BlogPosting JSON-LD")

        if len(p.title) > 70:
            warnings["titles over 70 characters"] += 1
        if len(description) > 160:
            warnings["descriptions over 160 characters"] += 1
        parsed_posts.append((path, p))

    for canonical, paths in canonical_seen.items():
        if len(paths) > 1:
            errors.append(f"Duplicate canonical {canonical} on {len(paths)} pages")

    duplicate_titles = sum(1 for _, n in title_counts.items() if n > 1 and _)
    duplicate_descriptions = sum(1 for _, n in description_counts.items() if n > 1 and _)
    if duplicate_titles:
        warnings["duplicate post title groups"] = duplicate_titles
    if duplicate_descriptions:
        warnings["duplicate post description groups"] = duplicate_descriptions

    # The only paired language landing pages are the Bangla and English home pages.
    for name, expected_lang in (("index.html", "bn"), ("en.html", "en")):
        path = ROOT / name
        if not path.is_file():
            errors.append(f"{name} is missing")
            continue
        p = parse(path)
        if not p.hreflang.get("bn", "").endswith("/") or p.hreflang.get("bn") != ORIGIN + "/":
            errors.append(f"{name}: missing reciprocal hreflang=bn homepage")
        if p.hreflang.get("en") != ORIGIN + "/en.html":
            errors.append(f"{name}: missing reciprocal hreflang=en page")
        if p.hreflang.get("x-default") != ORIGIN + "/":
            errors.append(f"{name}: missing x-default homepage")
        if p.lang != expected_lang:
            errors.append(f"{name}: expected html lang={expected_lang}, found {p.lang or '(missing)'}")

    # Report exact and very-close article-content matches. These are review candidates,
    # not grounds for deleting or merging posts.
    exact_content = {}
    docs = []
    for path, p in parsed_posts:
        normalized = re.sub(r"\s+", " ", p.article).strip().casefold()
        if len(normalized) < 500:
            continue
        digest = sha256(normalized.encode("utf-8")).hexdigest()
        exact_content.setdefault(digest, []).append(path.as_posix())
        sets, word_count = shingles(normalized)
        if word_count >= 100 and sets:
            docs.append((path.as_posix(), sets, simhash(sets), word_count))
    exact_groups = [v for v in exact_content.values() if len(v) > 1]

    near_pairs = []
    for i in range(len(docs)):
        name_a, set_a, hash_a, words_a = docs[i]
        for j in range(i + 1, len(docs)):
            name_b, set_b, hash_b, words_b = docs[j]
            if min(words_a, words_b) / max(words_a, words_b) < 0.85:
                continue
            if hamming(hash_a, hash_b) > 4:
                continue
            union = len(set_a | set_b)
            similarity = len(set_a & set_b) / union if union else 0
            if similarity >= 0.80:
                near_pairs.append((similarity, name_a, name_b))
    near_pairs.sort(reverse=True)

    print(f"SEO regression audit: {len(post_files)} generated post pages; {len(sitemap_urls)} sitemap URLs.")
    print(f"Sitemap post coverage: {len(expected_post_urls & sitemap_post_urls)}/{len(expected_post_urls)}.")
    print("Canonical, meta description, html language, and BlogPosting schema checks: "
          + ("PASS" if not errors else f"{max(0, len(post_files) - sum('post pages' in e for e in errors))} pages inspected"))
    print(f"Exact duplicate-content groups (report only): {len(exact_groups)}")
    for group in exact_groups[:20]:
        print("  EXACT: " + " | ".join(group))
    print(f"Near-duplicate content pairs at 80%+ shingle overlap (report only): {len(near_pairs)}")
    for similarity, left, right in near_pairs[:30]:
        print(f"  {similarity:.0%}: {left} <> {right}")
    for issue, count in sorted(warnings.items()):
        print(f"Editorial review: {issue}: {count}")
    if errors:
        print(f"FAIL: {len(errors)} structural SEO regression(s)")
        for error in errors[:100]:
            print("  " + error)
        return 1
    print("PASS: sitemap, post canonical/meta/schema, and bilingual landing-page hreflang checks.")
    print("Duplicate-content and editorial findings are report-only. No content was modified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
