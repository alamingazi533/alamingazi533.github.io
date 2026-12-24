#!/usr/bin/env python3
"""Guard non-blocking font stylesheet loading on category landing pages."""
from pathlib import Path

PAGES = [
    "c/alerts.html", "c/monetization.html", "c/recovery.html",
    "c/tax.html", "c/tips.html", "c/updates.html",
]
for page in PAGES:
    html = Path(page).read_text(encoding="utf-8")
    assert 'rel="preload" as="style"' in html, f"Missing font stylesheet preload: {page}"
    assert "this.onload=null;this.rel='stylesheet'" in html, f"Missing stylesheet activation: {page}"
    assert "<noscript><link href=\"https://fonts.googleapis.com/css2?" in html, f"Missing no-JS fallback: {page}"
    assert html.count("fonts.googleapis.com/css2?") == 2, f"Unexpected duplicate font request: {page}"
print(f"Category font-loading regression passed ({len(PAGES)} pages).")
