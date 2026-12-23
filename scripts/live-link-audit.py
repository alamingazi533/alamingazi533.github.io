#!/usr/bin/env python3
"""Live HTTP audit of sitemap pages, internal/external links, images and redirects.

Report-only: never rewrites content or follows a URL into a different site origin
without recording the redirect destination.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urldefrag
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import json
import re
import time
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://alamingazi533.github.io"
TIMEOUT = 18
WORKERS = 12
UA = "AlaminSiteLinkAudit/1.0 (+https://alamingazi533.github.io/)"

class PageRefs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.images = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in {"a", "area"} and a.get("href"):
            self.links.append(a["href"].strip())
        if tag in {"img", "source"}:
            for key in ("src", "data-src", "data-original", "poster"):
                if a.get(key):
                    self.images.append(a[key].strip())
            srcset = a.get("srcset", "")
            for item in srcset.split(","):
                candidate = item.strip().split()
                if candidate:
                    self.images.append(candidate[0])

def normalize(url):
    return urldefrag(url.strip())[0]

def fetch(url):
    headers = {"User-Agent": UA, "Accept": "*/*"}
    method_used = "HEAD"
    started = time.monotonic()
    try:
        req = Request(url, headers=headers, method="HEAD")
        try:
            response = urlopen(req, timeout=TIMEOUT)
        except HTTPError as exc:
            if exc.code not in {403, 405, 501}:
                raise
            method_used = "GET"
            req = Request(url, headers={**headers, "Range": "bytes=0-1023"}, method="GET")
            response = urlopen(req, timeout=TIMEOUT)
        with response:
            status = response.status
            final_url = response.geturl()
            return {"url": url, "status": status, "final_url": final_url,
                    "redirected": normalize(final_url) != normalize(url),
                    "method": method_used, "seconds": round(time.monotonic()-started, 2)}
    except HTTPError as exc:
        final_url = exc.geturl()
        return {"url": url, "status": exc.code, "final_url": final_url,
                "redirected": normalize(final_url) != normalize(url),
                "method": method_used, "error": str(exc.reason),
                "seconds": round(time.monotonic()-started, 2)}
    except Exception as exc:
        return {"url": url, "status": 0, "final_url": "",
                "redirected": False, "method": method_used,
                "error": str(exc)[:240], "seconds": round(time.monotonic()-started, 2)}

def is_local(url):
    p = urlsplit(url)
    return p.scheme in {"http", "https"} and (p.hostname or "").lower() == "alamingazi533.github.io"

sitemap = ET.parse(ROOT / "sitemap.xml").getroot()
sitemap_urls = sorted({normalize(n.text.strip()) for n in sitemap.findall(".//{*}loc") if n.text})
html_files = sorted(p for p in ROOT.rglob("*.html")
                    if p.is_file() and not (set(p.relative_to(ROOT).parts) & {".git", "node_modules", "_site"}))
internal, images = set(sitemap_urls), set()
external_variants = {}
for file in html_files:
    parser = PageRefs()
    try:
        parser.feed(file.read_text(encoding="utf-8"))
    except Exception:
        continue
    base = ORIGIN + "/" + file.relative_to(ROOT).as_posix()
    for raw in parser.links:
        raw = raw.strip()
        if not raw or raw.startswith("#") or raw.lower().startswith(("mailto:", "tel:", "javascript:", "data:", "blob:")):
            continue
        target = normalize(urljoin(base, raw))
        if is_local(target):
            internal.add(target)
        elif urlsplit(target).scheme in {"http", "https"}:
            # WhatsApp prefilled-message links differ only by their text payload.
            # Probe the shared phone endpoint once; checking hundreds of message
            # variants in parallel triggers provider rate limits and false alarms.
            parts = urlsplit(target)
            check_url = target
            if (parts.hostname or "").lower() == "wa.me":
                check_url = f"{parts.scheme}://{parts.netloc}{parts.path}"
            external_variants.setdefault(check_url, set()).add(target)
    for raw in parser.images:
        if not raw or raw.startswith("data:"):
            continue
        target = normalize(urljoin(base, raw))
        if urlsplit(target).scheme in {"http", "https"}:
            images.add(target)

# Include the main origin and sitemap pages in the page check; image URLs are checked
# separately so the report distinguishes missing content from missing media.
checks = {}
for kind, values in (("internal_page", internal), ("external_link", set(external_variants)), ("image", images)):
    for url in values:
        checks[(kind, url)] = url

results = []
with ThreadPoolExecutor(max_workers=WORKERS) as pool:
    futures = {pool.submit(fetch, url): key for key, url in checks.items()}
    for future in as_completed(futures):
        kind, _ = futures[future]
        item = future.result()
        item["kind"] = kind
        if kind == "external_link":
            variants = sorted(external_variants.get(item["url"], {item["url"]}))
            item["source_url_count"] = len(variants)
            if len(variants) > 1:
                item["source_url_samples"] = variants[:3]
        results.append(item)
results.sort(key=lambda x: (x["kind"], x["url"]))

def bad(x):
    # 429 is a rate-limit response, not proof that the target is dead.
    return x["status"] == 0 or (x["status"] >= 400 and x["status"] != 429)

summary = {}
for kind in ("internal_page", "external_link", "image"):
    group = [x for x in results if x["kind"] == kind]
    summary[kind] = {
        "checked": len(group),
        "source_url_variants": sum(x.get("source_url_count", 1) for x in group) if kind == "external_link" else len(group),
        "broken_or_unreachable": sum(bad(x) for x in group),
        "rate_limited": sum(x["status"] == 429 for x in group),
        "redirected": sum(x["redirected"] for x in group),
        "redirect_chains": sum(x["redirected"] and x["status"] < 400 for x in group),
    }

report = {
    "origin": ORIGIN,
    "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "sitemap_urls": len(sitemap_urls),
    "html_files_scanned": len(html_files),
    "summary": summary,
    "redirect_groups": {},
    "issues": [x for x in results if bad(x) or x["status"] == 429 or x["redirected"]],
}
from collections import Counter
redirect_counts = Counter(
    (urlsplit(x["url"]).hostname or "", urlsplit(x["final_url"]).hostname or "")
    for x in results if x["redirected"]
)
report["redirect_groups"] = [
    {"from_host": source, "to_host": target, "count": count}
    for (source, target), count in sorted(redirect_counts.items(), key=lambda item: (-item[1], item[0]))
]
out = ROOT / "artifacts" / "live-link-audit.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

print(f"Sitemap URLs: {len(sitemap_urls)} | HTML source files scanned: {len(html_files)}")
for kind, data in summary.items():
    print(f"{kind}: checked={data['checked']} broken/unreachable={data['broken_or_unreachable']} redirects={data['redirected']}")
for item in report["issues"][:160]:
    status = "RATE_LIMITED 429" if item["status"] == 429 else (item["status"] or "NETWORK_ERROR")
    print(f"{item['kind'].upper()} {status} {item['url']}" +
          (f" -> {item['final_url']}" if item["redirected"] else "") +
          (f" [{item.get('error')}]" if item.get("error") else ""))
print(f"Full machine-readable report: {out.relative_to(ROOT)}")
print("Report-only: no published pages, links, images, redirects or user data were modified.")
