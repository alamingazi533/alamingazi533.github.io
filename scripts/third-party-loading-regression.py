#!/usr/bin/env python3
"""Guard scheduled vendor loading without disabling site services."""
from pathlib import Path

html = Path("index.html").read_text(encoding="utf-8")

required = {
    "shared idle loader": "window.__scheduleSiteVendor = window.__scheduleSiteVendor || function",
    "Google Analytics queued config": "gtag('config', 'G-9W1LPWBCYD')",
    "Google tag scheduled": "'site-google-tag',1800",
    "OneSignal scheduled": "'site-onesignal-sdk',3000",
    "OneSignal initialization": "await OneSignal.init({",
    "OneSignal prompt remains enabled": "autoPrompt: true",
    "AdSense scheduled after initial render": "'site-adsense-sdk',5000",
    "AdSense publisher id preserved": "ca-pub-9446828545506016",
    "Google Fonts optional display preserved": "display=optional",
}
for label, needle in required.items():
    if needle not in html:
        raise SystemExit(f"FAIL: {label} missing from index.html")

for raw in (
    'src="https://www.googletagmanager.com/gtag/js',
    'src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js',
    'src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
):
    if raw in html:
        raise SystemExit(f"FAIL: vendor script bypasses scheduled loader: {raw}")

print("PASS: Analytics, OneSignal and AdSense remain configured and load through the idle scheduler; Google Fonts display=optional is preserved.")
