#!/usr/bin/env python3
"""Verify exact SRI digests for pinned third-party CDN assets and source wiring."""
import base64
import hashlib
import re
import urllib.request
from pathlib import Path

ASSETS = {
    "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js":
        "sha512-BNaRQnYJYiPSqHHDb58B0yaPfCu+Wgds8Gp/gU33kqBtgNS4tSPHuGibyoeqMV/TJlSKda6FXzoEyYGjTe+vXA==",
    "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js":
        "sha512-qZvrmS2ekKPF2mSznTQsxqPgnpkI4DNTlrdUmTzrDgektczlKNRRhy5X5AAOnx5S09ydFYWWNSfcEqDTTHgtNA==",
    "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js":
        "sha512-CNgIRecGo7nphbeZ04Sc13ka07paqdeTu0WR1IM4kNcpmBAUSHSQX0FslNhTDadL4O5SAGapGt4FodqL8My0mA==",
}

def sri_for(data: bytes) -> str:
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode("ascii")
    return "sha512-" + digest

# The inventory scanner must recognize SRI passed by the shared JS loader,
# regardless of whether the call appears in HTML or a standalone JS file.
import importlib.util
scanner_path = Path("scripts/security-supply-chain-audit.py")
spec = importlib.util.spec_from_file_location("security_supply_chain_audit", scanner_path)
scanner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scanner)
valid_loader = """await loadExternalScriptOnce(
    'https://cdn.example.test/lib.js',
    'lib-sdk',
    'sha512-abc=='
);"""
valid_match = next(scanner.RUNTIME_PATTERNS[1][1].finditer(valid_loader))
if not scanner.runtime_has_sri(valid_loader, "script-loader-call", valid_match):
    raise SystemExit("Inventory scanner failed to recognize shared-loader SRI.")
missing_loader = "loadExternalScriptOnce('https://cdn.example.test/lib.js','lib-sdk');"
missing_match = next(scanner.RUNTIME_PATTERNS[1][1].finditer(missing_loader))
if scanner.runtime_has_sri(missing_loader, "script-loader-call", missing_match):
    raise SystemExit("Inventory scanner incorrectly accepted a loader without SRI.")
adjacent_loader = (
    "loadExternalScriptOnce('https://cdn.example.test/lib.js','lib-sdk');"
    "loadExternalScriptOnce('https://cdn.example.test/other.js','other-sdk','sha512-abc==');"
)
adjacent_match = next(scanner.RUNTIME_PATTERNS[1][1].finditer(adjacent_loader))
if scanner.runtime_has_sri(adjacent_loader, "script-loader-call", adjacent_match):
    raise SystemExit("Inventory scanner borrowed SRI from an adjacent loader call.")
print("PASS inventory scanner recognizes shared-loader SRI in HTML and JS sources.")

for url, expected in ASSETS.items():
    request = urllib.request.Request(url, headers={"User-Agent": "site-sri-regression/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise SystemExit(f"CDN returned HTTP {response.status}: {url}")
        actual = sri_for(response.read())
    if actual != expected:
        raise SystemExit(f"SRI mismatch for {url}: expected {expected}, got {actual}")
    print(f"PASS exact CDN SHA-512: {url}")

site_js = Path("site-app.js").read_text(encoding="utf-8")
qr_html = Path("qr-code.html").read_text(encoding="utf-8")
for url, expected in ASSETS.items():
    if url not in site_js:
        raise SystemExit(f"Missing pinned asset URL in site-app.js: {url}")
    if expected not in site_js:
        raise SystemExit(f"Missing SRI digest in site-app.js: {url}")
if "x.integrity=integrity" not in site_js or "x.crossOrigin='anonymous'" not in site_js:
    raise SystemExit("Shared lazy loader does not set integrity and anonymous CORS before append.")
qr_url = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"
qr_hash = ASSETS[qr_url]
qr_start = qr_html.find('<script src="' + qr_url + '"')
qr_end = qr_html.find(">", qr_start)
qr_tag = qr_html[qr_start:qr_end + 1] if qr_start >= 0 and qr_end >= 0 else ""
if not qr_tag or qr_hash not in qr_tag or 'crossorigin="anonymous"' not in qr_tag.lower():
    raise SystemExit("Standalone QR page is missing matching SRI/CORS attributes.")
print("PASS source SRI wiring and CORS attributes.")
