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

# Protect the remaining third-party integrations and verify their privacy disclosures.
site_app = Path("site-app.js").read_text(encoding="utf-8")
privacy = Path("privacy.html").read_text(encoding="utf-8")

additional_required = {
    "Tawk.to script host remains configured": "https://embed.tawk.to/",
    "Tawk.to remains asynchronously loaded": "s1.async = true;",
    "Tawk.to keeps its deferred idle loading": "requestIdleCallback(loadTawk,{timeout:3000})",
}
for label, needle in additional_required.items():
    if needle not in html:
        raise SystemExit(f"FAIL: {label} missing from index.html")

geojs_endpoint = "https://get.geojs.io/v1/ip/geo.json"
if geojs_endpoint not in site_app:
    raise SystemExit("FAIL: expected GeoJS visit-location integration was not found in site-app.js")
if "IP-ভিত্তিক একটি তৃতীয় পক্ষের সেবার মাধ্যমে" not in privacy or "আনুমানিক শহর/দেশ" not in privacy:
    raise SystemExit("FAIL: privacy.html does not disclose the IP-based approximate city/country lookup")
for label, needle in {
    "Google Analytics disclosure": "Google Analytics",
    "Google AdSense disclosure": "Google AdSense",
    "OneSignal disclosure": "OneSignal",
    "Tawk.to disclosure": "Tawk.to",
    "Google Fonts disclosure": "Google Fonts",
}.items():
    if needle not in privacy:
        raise SystemExit(f"FAIL: privacy.html is missing the {label}")

# Catch accidental insecure literal third-party URLs in the primary runtime files.
from urllib.parse import urlsplit
import re
insecure = []
for path, source in (("index.html", html), ("site-app.js", site_app)):
    for url in re.findall(r"""https?://[^\s"'<>]+""", source):
        parsed = urlsplit(url.rstrip(");,"))
        if parsed.scheme == "http" and parsed.hostname not in {"localhost", "127.0.0.1", "www.w3.org"}:
            insecure.append((path, url))
if insecure:
    for path, url in insecure[:20]:
        print(f"INSECURE_URL {path}: {url}")
    raise SystemExit(f"FAIL: found {len(insecure)} literal non-local HTTP URL(s)")

print("PASS: Analytics, OneSignal, AdSense and Tawk.to integrations remain configured with deferred/async loading.")
print("PASS: GeoJS approximate-location processing and all checked vendor categories are disclosed in privacy.html.")
print("PASS: no literal non-local HTTP URLs found in index.html or site-app.js.")

