# Third-party Script & SRI Inventory

**Repository:** https://github.com/alamingazi533/alamingazi533.github.io  
**Audited Main commit:** `c7a4f7dd70e63e201a69a235e95e8adef5bbf924`  
**Audit date:** 2026-12-25  
**Mode:** Read-only source audit; no production deployment.

## Scope and prior work

PR #203 (`e7293f024b6ce85b722cfb174e67dce1e103abc5`) added third-party loading/privacy regression coverage and workflow security checks. PR #204 (`c7a4f7dd70e63e201a69a235e95e8adef5bbf924`) recorded the earlier inventory: 447 HTML pages, 441 third-party script references, five unique URLs, and no SRI on those references. Its existing CI step `Inventory third-party script integrity` passed in Site safety run 51614177208.

The earlier scanner did not inspect external loader calls inside standalone JavaScript files. This PR expands the report-only scanner to inspect static HTML script tags plus literal scheduled loaders, shared script-loader calls, literal script.src assignments, and dynamic import() URLs in HTML and JS/MJS files. CI output is the authoritative complete count for this expanded source scan.

## Identified script families and SRI decision

| Script / vendor | Loading pattern | SRI recommendation |
|---|---|---|
| Google AdSense | Static script tags across generated pages; scheduled runtime loader on homepage | **Do not pin.** Vendor-managed ad code and downstream resources can change; a fixed hash can break ad delivery. Keep enabled. |
| Google tag / Analytics | Scheduled runtime loader in homepage | **Do not pin.** Mutable Google-managed endpoint. Keep enabled. |
| OneSignal Web SDK | Scheduled runtime loader in homepage | **Do not pin.** Vendor-managed SDK and service-worker integration; fixed hash is brittle. Keep enabled. |
| Tawk.to | Dynamically creates script element and assigns account-specific embed URL | **Do not pin.** Vendor/account-managed chat runtime can change. Keep enabled. |
| QRCode.js | Static versioned cdnjs URL on qr-code.html; also requested by the shared receipt-library loader | **SRI is feasible** for the immutable cdnjs 1.0.0 file after independently verifying the exact bytes. For the dynamic path, the loader must set integrity and crossOrigin before append. |
| html2canvas | Dynamically loaded by the receipt-library loader from versioned cdnjs 1.4.1 | **SRI is feasible** after verifying exact bytes and CORS. Dynamic loader needs integrity and crossOrigin properties before append. |
| jsPDF | Dynamically loaded by the receipt-library loader from versioned cdnjs 2.5.1 | **SRI is feasible** after verifying exact bytes and CORS. Dynamic loader needs integrity and crossOrigin properties before append. |
| countries-browser ESM | Dynamic import from versioned jsDelivr package URL | **No direct SRI on import().** Do not invent an integrity pin. If stronger integrity is required, evaluate vendoring or a static module/modulepreload design with a reviewed dependency graph. |

Google Fonts are stylesheets, not scripts, and therefore are outside the script-SRI count. GeoJS is a JSON API request, not a JavaScript resource. Google Apps Script endpoints are data/API requests in the inspected client code; Apps Script-generated responses and server-side dependencies require separate runtime/server-side review.

## Why SRI is absent

SRI is most useful for fixed, immutable third-party files. A browser checks the downloaded bytes against the declared digest and blocks the resource if it differs. That is suitable for exact, versioned library assets when the vendor provides stable bytes and the response supports CORS.

It is not safe to attach a guessed or periodically refreshed hash to vendor-controlled endpoints such as AdSense, Google tag, OneSignal, or Tawk.to. These endpoints may legitimately change without a URL version change, and SRI would turn a vendor update into a broken integration. Dynamic SDKs may also load additional scripts that a single top-level hash would not cover.

## Changes in this PR

- Improve only the report-only inventory script so it includes JS/MJS runtime loader references that the previous HTML-only scan missed.
- Keep the existing Site safety workflow invocation; no duplicate workflow is added.
- Add this audit decision record.
- Add SRI to the three immutable, versioned cdnjs assets (html2canvas 1.4.1, jsPDF 2.5.1, QRCode.js 1.0.0). The shared lazy loader sets integrity, crossOrigin, and referrerPolicy before appending the script; the standalone QR page pins the same QRCode.js asset.
- Add a CI regression that downloads the exact CDN URLs and recomputes SHA-512, so a mismatch fails the PR before merge. This is source/CI validation, not a live browser test.
- Keep AdSense, Analytics, OneSignal, Tawk.to, countries-browser, Apps Script, Google Sheets, posts, applications, and user data unchanged.
- Do not disable or alter AdSense, Analytics, OneSignal, Tawk.to, Apps Script, Google Sheets, posts, applications, or user data.

## Validation

The updated scanner is run by the existing `Inventory third-party script integrity` step in Site safety checks. The PR Actions run is required before approval. Existing third-party loading/privacy regression and workflow-security checks must remain green.
