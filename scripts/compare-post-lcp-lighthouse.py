#!/usr/bin/env python3
"""Compare four monitored post pages with identical mobile/desktop Lighthouse settings."""
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
post_ids = ("015e8dc1", "09196ce8", "26161bc3", "53cca926")
print("| Post | Device | Main LCP | PR LCP | Change | Main score | PR score |")
print("|---|---|---:|---:|---:|---:|---:|")

for post_id in post_ids:
    for device in ("mobile", "desktop"):
        def read(side):
            report = root / f"{post_id}-{side}-{device}.json"
            data = json.loads(report.read_text(encoding="utf-8"))
            audits = data.get("audits", {})
            lcp = (audits.get("largest-contentful-paint") or {}).get("numericValue")
            score = (data.get("categories", {}).get("performance") or {}).get("score")
            return (
                float(lcp) if isinstance(lcp, (int, float)) else None,
                round(score * 100) if isinstance(score, (int, float)) else None,
            )

        baseline, candidate = read("main"), read("pr")
        def fmt(value):
            return "n/a" if value is None else f"{value:.0f} ms"
        change = "n/a" if baseline[0] is None or candidate[0] is None else f"{candidate[0] - baseline[0]:+.0f} ms"
        print(f"| {post_id} | {device} | {fmt(baseline[0])} | {fmt(candidate[0])} | {change} | {baseline[1] if baseline[1] is not None else 'n/a'} | {candidate[1] if candidate[1] is not None else 'n/a'} |")
