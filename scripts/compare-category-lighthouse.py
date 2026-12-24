#!/usr/bin/env python3
"""Summarize matched mobile/desktop Lighthouse comparisons for category pages."""
import json, sys
from pathlib import Path
root=Path(sys.argv[1])
print("| Page | Device | Main score | PR score | Main LCP | PR LCP | Main TBT | PR TBT |")
print("|---|---|---:|---:|---:|---:|---:|---:|")
for slug in ("alerts","monetization","recovery"):
  for device in ("mobile","desktop"):
    def read(side):
      p=root/f"{slug}-{side}-{device}.json"
      d=json.loads(p.read_text(encoding="utf-8")); a=d.get("audits",{})
      def metric(k):
        v=(a.get(k) or {}).get("numericValue")
        return float(v) if isinstance(v,(int,float)) else None
      score=(d.get("categories",{}).get("performance",{}).get("score"))
      return (round(score*100) if isinstance(score,(int,float)) else None, metric("largest-contentful-paint"), metric("total-blocking-time"))
    b,n=read("main"),read("pr")
    def fmt(v): return "n/a" if v is None else f"{v:.0f}"
    print(f"| {slug} | {device} | {fmt(b[0])} | {fmt(n[0])} | {fmt(b[1])} ms | {fmt(n[1])} ms | {fmt(b[2])} ms | {fmt(n[2])} ms |")
