#!/usr/bin/env python3
"""Compare local-main and PR-branch Lighthouse lab runs using the same runner."""
import json
import sys
from pathlib import Path

if len(sys.argv) != 5:
    raise SystemExit("Usage: compare-local-lighthouse.py before-mobile.json after-mobile.json before-desktop.json after-desktop.json")

def read(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    audits = data.get("audits", {})
    def metric(audit_id):
        audit = audits.get(audit_id) or {}
        value = audit.get("numericValue")
        return float(value) if isinstance(value, (int, float)) else None
    performance = (data.get("categories", {}).get("performance", {}).get("score"))
    js_audit = audits.get("mainthread-work-breakdown") or {}
    js_parts = {}
    for item in (js_audit.get("details") or {}).get("items", []):
        group = item.get("group")
        duration = item.get("duration")
        if group and isinstance(duration, (int, float)):
            js_parts[group] = js_parts.get(group, 0.0) + float(duration)
    js_execution = js_parts.get("scriptEvaluation", 0.0)
    js_parse = js_parts.get("scriptParseCompile", 0.0)
    bootup_items = ((audits.get("bootup-time") or {}).get("details") or {}).get("items", [])
    site_app = next((item for item in bootup_items if "site-app.js" in str(item.get("url", ""))), {})
    return {
        "performance": round(performance * 100) if isinstance(performance, (int, float)) else None,
        "tbt_ms": metric("total-blocking-time"),
        "lcp_ms": metric("largest-contentful-paint"),
        "cls": metric("cumulative-layout-shift"),
        "js_execution_ms": js_execution,
        "js_parse_compile_ms": js_parse,
        "js_total_ms": js_execution + js_parse,
        "site_app_execution_ms": float(site_app["scripting"]) if isinstance(site_app.get("scripting"), (int, float)) else None,
        "site_app_parse_compile_ms": float(site_app["scriptParseCompile"]) if isinstance(site_app.get("scriptParseCompile"), (int, float)) else None,
        "site_app_total_ms": float(site_app["total"]) if isinstance(site_app.get("total"), (int, float)) else None,
    }

labels = ["Mobile", "Desktop"]
pairs = [(Path(sys.argv[1]), Path(sys.argv[2])), (Path(sys.argv[3]), Path(sys.argv[4]))]
print("| Profile | Metric | Main baseline | PR branch | Change |")
print("|---|---|---:|---:|---:|")
for label, (before_path, after_path) in zip(labels, pairs):
    before, after = read(before_path), read(after_path)
    for key, title, unit in [
        ("performance", "Performance score", ""),
        ("tbt_ms", "TBT", " ms"),
        ("lcp_ms", "LCP", " ms"),
        ("cls", "CLS", ""),
        ("js_execution_ms", "JS execution", " ms"),
        ("js_parse_compile_ms", "JS parse/compile", " ms"),
        ("js_total_ms", "JS execution + parse", " ms"),
        ("site_app_execution_ms", "site-app.js execution", " ms"),
        ("site_app_parse_compile_ms", "site-app.js parse/compile", " ms"),
        ("site_app_total_ms", "site-app.js total", " ms"),
    ]:
        b, a = before[key], after[key]
        if b is None or a is None:
            print(f"| {label} | {title} | n/a | n/a | n/a |")
            continue
        delta = a - b
        fmt = (lambda x: f"{x:.3f}") if key == "cls" else (lambda x: f"{x:.1f}" if key.endswith("_ms") else f"{x:.0f}")
        print(f"| {label} | {title} | {fmt(b)}{unit} | {fmt(a)}{unit} | {delta:+.1f}{unit} |")
