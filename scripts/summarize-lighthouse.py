#!/usr/bin/env python3
"""Summarize Lighthouse lab reports without presenting them as CrUX field data."""
from pathlib import Path
import json

def metric(report, audit_id, field="numericValue"):
    audit = report.get("audits", {}).get(audit_id, {})
    return audit.get(field)

rows = []
for path in sorted(Path("artifacts/lighthouse").glob("*.report.json")):
    try:
        report = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        continue
    categories = report.get("categories", {})
    rows.append({
        "report": path.name,
        "requested_url": report.get("requestedUrl"),
        "final_url": report.get("finalUrl"),
        "device": report.get("configSettings", {}).get("formFactor"),
        "scores": {
            key: round(value.get("score") * 100) if value.get("score") is not None else None
            for key, value in categories.items()
        },
        "lab_metrics": {
            "lcp_ms": metric(report, "largest-contentful-paint"),
            "cls": metric(report, "cumulative-layout-shift"),
            "tbt_ms": metric(report, "total-blocking-time"),
            "fcp_ms": metric(report, "first-contentful-paint"),
            "speed_index_ms": metric(report, "speed-index"),
        },
        "data_type": "Lighthouse lab data (not CrUX field data)",
    })

out = Path("artifacts/lighthouse/lighthouse-summary.json")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({"report_count": len(rows), "results": rows}, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Summarized {len(rows)} Lighthouse lab reports.")
