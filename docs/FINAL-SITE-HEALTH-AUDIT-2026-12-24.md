# Final Site Health Audit — 2026-12-24

**Website:** https://alamingazi533.github.io/  
**Repository:** https://github.com/alamingazi533/alamingazi533.github.io  
**Audit mode:** Read-only; no production deployment.

## Executive result

The existing Site safety checks workflow completed successfully on 2026-12-24. Its whole-site static and live URL audits found **no broken internal page targets, local assets, internal live pages, or image URLs** in the checked set. No HTTP 404 or 500 was reported for first-party page or image checks.

This report records results already produced by the repository's existing audit scripts. It deliberately adds no duplicate audit implementation.

## Verified counts

| Check | Result |
|---|---:|
| Sitemap URLs | 439 |
| Generated post pages | 414 |
| Sitemap post coverage | 414 / 414 |
| HTML source pages scanned | 447 |
| Static internal page links checked | 14,203 |
| Local asset references checked | 904 |
| Anchor fragments checked | 3,428 |
| Potential missing local page targets | 0 |
| Potential missing local assets | 0 |
| Potential missing anchor targets | 0 |
| Live internal page URLs checked | 854 |
| Broken / unreachable live internal pages | 0 |
| Live image URLs checked | 1,887 |
| Broken / unreachable live image URLs | 0 |
| Duplicate sitemap URLs | 0 |
| Posts with valid BlogPosting schema | 414 / 414 |
| Posts with BreadcrumbList schema | 414 / 414 |
| Posts with inbound static HTML links | 414 / 414 |
| Existing post metadata / schema issues | 0 |

## Requested audit areas

### 1. Homepage, category and post HTTP availability

The live audit checked 854 first-party page URLs, including the sitemap URLs and discovered internal links. It reported zero broken or unreachable first-party page URLs and zero internal redirects. No first-party HTTP 404 or 500 was reported.

### 2. Broken internal links

The local crawl scanned 447 HTML files, checked 14,203 internal page links and 3,428 fragment targets. It found zero missing local page targets and zero missing anchor targets.

### 3. Broken images and missing assets

The local crawl checked 904 local asset references and found zero missing files. The live audit checked 1,887 image URLs and found zero broken or unreachable image URLs.

### 4. Sitemap and robots.txt

The sitemap contains 439 unique URLs, including all 414 generated post pages. The workflow's sitemap check parsed the XML, rejected duplicate URLs, enforced the site's HTTPS host and clean paths, and confirmed that every sitemap URL maps to a file in the repository. The repository robots.txt allows public crawling, excludes the admin page, and declares the sitemap URL. The sitemap XML and robots.txt contents were inspected in the repository; the batch live HTTP checker did not independently record direct response codes for the `/sitemap.xml` and `/robots.txt` endpoints, so those two endpoint status codes remain unverified.

### 5. Canonical and redirects

The whole-site SEO regression passed canonical checks for generated posts. The live URL audit reported zero redirects for first-party page URLs. External links produced 420 redirects among 426 unique external endpoints; these were successful HTTP responses with a changed final URL, not first-party redirect failures.

### 6. Structured data

All 414 generated posts passed BlogPosting and BreadcrumbList regression checks. The workflow reported zero existing post metadata/schema issue pages. Every checked post had a valid BreadcrumbList with the expected home, category and canonical post URLs.

### 7. HTTP errors

No first-party 404 or 500 was reported by the live page and image audit. No first-party URL was classified as broken or unreachable.

## Warnings and limitations

- One external endpoint, `https://www.aboutads.info/choices/`, returned HTTP 429 (rate limited). This is not a first-party site error and was not classified as a broken link. Recheck that external endpoint later.
- 420 external redirects were recorded; successful redirects are not automatically defects. Review only if a particular destination is unexpected.
- The live audit uses HEAD requests and falls back to a small ranged GET for endpoints that reject HEAD. Results are a time-stamped snapshot; third-party endpoints can change.
- The third-party supply-chain inventory reports 441 script references without SRI across five unique third-party script URLs. This is a pre-existing review item, not changed by this health audit. No AdSense, Analytics, OneSignal, Tawk.to, or other third-party service was disabled or modified.
- Direct live HTTP status codes for `/sitemap.xml` and `/robots.txt` were not independently captured; their repository contents/configuration were checked.
- Google Rich Results eligibility is not certified by this repository regression test alone; the test verifies JSON-LD structure and required types, not Google's external rich-result policy decisions.

## Actions / regression results

The completed Site safety checks run **51614177208** passed all steps, including:
- JavaScript syntax and existing security / backup regression checks
- generated post metadata and structured data checks
- sitemap and receipt structure checks
- whole-site SEO and BreadcrumbList regression checks
- internal-link and live page / image / redirect audits
- mobile and desktop browser smoke tests
- sitemap reader-layout audit

The workflow's live audit reported:
- `internal_page: checked=854 broken/unreachable=0 redirects=0`
- `image: checked=1887 broken/unreachable=0 redirects=0`

The run was associated with PR #196's audit-only branch. Its site-health scripts and source-page audit results are retained as CI artifacts. The workflow is also being exercised by the current PR validation run for the latest main baseline.

## Safety and scope

- No Apps Script or Google Sheets code/data was changed.
- No applications, posts, URLs, static page content, or user data were changed.
- No AdSense or third-party integration was removed, disabled, or modified.
- No production deployment was performed.
- No merge was performed. Central review and merge remain required.

**Conclusion:** The automated repository and live-site health checks passed for first-party pages, internal links, local assets, images, sitemap coverage, post canonical metadata and structured data. The only observed live URL warning was a third-party HTTP 429 rate limit.