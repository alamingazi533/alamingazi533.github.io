#!/usr/bin/env python3
"""Guard scheduled vendor loading without disabling site services."""
from pathlib import Path

html = Path("index.html").read_text(encoding="utf-8")

required = {
    "shared idle loader": "window.__scheduleSiteVendor = window.__scheduleSiteVendor || function",
    "Google Analytics queued config": "gtag('config', 'G-9W1LPWBCYD')",
    "Google tag scheduled after initial render": "'site-google-tag',6000",
    "OneSignal scheduled after initial render": "'site-onesignal-sdk',8000",
    "OneSignal initialization": "await OneSignal.init({",
    "OneSignal prompt remains enabled": "autoPrompt: true",
    "AdSense scheduled after initial render": "'site-adsense-sdk',5000",
    "AdSense publisher id preserved": "ca-pub-9446828545506016",
    "Google Fonts optional display preserved": "display=optional",
}
for label, needle in required.items():
    if needle not in html:
        raise SystemExit(f"FAIL: {label} missing from index.html")


loader_start = html.index("window.__scheduleSiteVendor = window.__scheduleSiteVendor || function")
loader_end = html.index("</script>", loader_start)
loader = html[loader_start:loader_end]
if "Math.max(0,Number(timeout)||0)" not in loader or "requestIdleCallback(run,{timeout:2500})" not in loader:
    raise SystemExit("Vendor loader must apply a minimum post-load delay and then use an idle callback")
if "window.dataLayer = window.dataLayer || []" not in html or "gtag('config', 'G-9W1LPWBCYD')" not in html:
    raise SystemExit("Analytics events must remain queued before the vendor script loads")

for raw in (
    'src="https://www.googletagmanager.com/gtag/js',
    'src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js',
    'src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
):
    if raw in html:
        raise SystemExit(f"FAIL: vendor script bypasses scheduled loader: {raw}")

print("PASS: Analytics, OneSignal and AdSense remain configured and load through the idle scheduler; Google Fonts display=optional is preserved.")
