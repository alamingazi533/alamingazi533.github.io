# Remaining Work — PR #226

Last reconciled: 2026-12-28
Branch: audit/final-remediation-batch-2026-12-27
PR: #226 (Draft; keep unmerged)
Exact head reviewed: b6b9d297802a98da4f8c5744d033fbb48a531609

This file lists unfinished work only. The current-head security policy, site safety, and Lighthouse workflows have completed successfully. No production deployment, Apps Script deployment, or live data mutation was performed.

## Latest completed evidence

- Exact current head `b6b9d297802a98da4f8c5744d033fbb48a531609`:
  - Workflow security policy run 52190448482: SUCCESS.
  - Site safety checks run 52190448343: SUCCESS.
  - Lighthouse performance audit run 52190448360: SUCCESS.
- Current-head Site Safety artifact `site-link-reader-audit` (18008411354; expires 2027-01-10):
  - 439 sitemap URLs and 448 HTML files scanned. Mobile layout: 439 checked, horizontal overflow 0, missing H1 0. Reader audit: 414 generated posts/article pages, 341 TOC pages, 2,965 TOC anchors checked, 414 sharebar pages, 833 images with alt, 0 without alt; failures list empty.
  - Link audit: 855 internal links checked, broken/unreachable 0, rate-limited 0, redirected 0. 1,534 images checked, broken/unreachable 0, rate-limited 0, redirected 0. 427 external links checked: broken/unreachable 0, one rate-limited response (429; not confirmed broken), 421 redirects, redirect loops 0, HTTPS downgrades 0.
  - Privacy runtime audit was a local Chromium/Playwright preview. Apps Script calls were blocked before dispatch to avoid production writes. It is not complete privacy assurance or Apps Script integration validation.
- Current-head Lighthouse artifact `lighthouse-performance-reports` (18009280575; expires 2027-01-27): 16 mobile/desktop reports. Home: mobile and desktop Performance 100, Accessibility 100, SEO 100. Three categories: mobile and desktop Performance 100, Accessibility 98, SEO 100. Four monitored posts: desktop Performance 97–100; mobile Performance 79 for posts 015e8dc1 and 53cca926, 100 for 09196ce8, and 99 for 26161bc3. All four posts Accessibility 98 and SEO 100. CLS was 0 in all 16 reports.
  - All reports show Best Practices 77. The failed audits identify third-party cookies and Chrome DevTools Issues-panel findings; these are not represented as performance or SEO failures. Review third-party vendors and browser issues separately before changing/removing site features.
  - The two lower-scoring mobile post reports show simulated LCP 5,838.6 ms and 5,856.6 ms; separate Chrome trace observed LCP is 418 ms and 447 ms. Lighthouse scoring uses simulated LCP; observed trace LCP is separate. These are lab measurements, not CrUX field data.
  - Privacy runtime evidence is local-only and does not validate Apps Script/Sheets/Drive behavior.
- Previous verified baseline `8a38a88bcdeb6f467f09f103751b309d96b4caae` evidence follows for historical comparison; it is not the current PR head.

- Historical Site Safety artifact:
  - Artifact `site-link-reader-audit` (17992916225; expires 2027-01-10): 439 sitemap URLs and 448 HTML files scanned. Mobile layout: 439 checked, horizontal overflow 0, missing H1 0. Reader audit: 414 generated posts/article pages, 341 TOC pages, 2,965 TOC anchors checked, 414 sharebar pages, 833 images with alt, 0 without alt; failures list empty.
  - Link audit: 855 internal links checked, broken/unreachable 0, rate-limited 0, redirected 0. 1,534 images checked, broken/unreachable 0, rate-limited 0, redirected 0. 427 external links checked: broken/unreachable 0, one rate-limited response (429; not confirmed broken), 421 redirects, redirect loops 0, HTTPS downgrades 0.
  - Privacy runtime audit was a local Chromium/Playwright preview. Apps Script calls were blocked before dispatch to avoid production writes. This is not a complete privacy assurance or Apps Script integration test.
- Previous-baseline Lighthouse artifact `lighthouse-performance-reports` (17992928515; expires 2027-01-26): 16 standalone mobile/desktop reports. Home: mobile Performance 98, Accessibility 100, SEO 100; desktop Performance 100, Accessibility 100, SEO 100. Three category pages: mobile and desktop Performance 100, Accessibility 98, SEO 100. Four monitored posts: desktop Performance 97–100; mobile Performance 80 for posts 015e8dc1 and 53cca926, and 100 for 09196ce8 and 26161bc3. All four posts' standalone reports show Accessibility 98 and SEO 100. CLS was 0 on all category and post reports; home mobile CLS was 0.008.
  - Important metric distinction: the two lower-scoring mobile post reports show simulated LCP 5,421 ms and 5,040 ms, while separate Chrome trace observed LCP is 349 ms and 271 ms. The report explicitly separates simulated scoring LCP from observed trace LCP; do not treat the observed metric as the Lighthouse scoring input.
  - A separate main-vs-PR post comparison in the same artifact reports PR LCP 807–838 ms and Performance score 100 for all four posts, with changes of +2 to +29 ms versus main. These comparison figures use a different comparison profile from the standalone reports above; retain both datasets distinctly and do not merge them into a single claim.
  - Homepage main-vs-PR comparison: mobile Performance 95→99, TBT 217.2→23.0 ms, LCP 1652.0→1651.6 ms, CLS 0; desktop Performance 100→100, TBT 0, LCP 362.4→611.3 ms, CLS 0. Category comparison: all six main/PR device-page runs Performance 100; post comparison scores 100 throughout. Lab data only, not CrUX field-user data.
- The latest summary script now emits separate `lcp_simulated_ms` and `lcp_observed_ms` fields, plus an interpretation string. Its artificial-data unit check passed; the current-head Lighthouse workflow also completed SUCCESS and uploaded the report artifact.
- Earlier targeted LCP investigation found the monitored hero images already preloaded, fetchpriority=high, eager-loaded, responsive, dimensioned, and preconnected. No safe deterministic code-only fix was identified; no blind content/image edits were made.
- Prior-head evidence and artifacts remain in GitHub Actions history; do not present them as current-head evidence.

## Remaining tasks

1. Complete isolated Apps Script runtime tests.
   - CAPTCHA isolated reset and sequential rolling-window harness: PASS (user-reported logs recorded in audit/runtime-evidence/CAPTCHA-LIMITER-SEQUENTIAL-RUNTIME-2026-12-27.md).
   - One 40-attempt concurrent-batch smoke run was observed, but true overlapping multi-execution contention was NOT tested.
   - Disposable 12-trigger ScriptLock contention harness is prepared at security-fixes/ISOLATED-SCRIPTLOCK-CONTENTION-HARNESS.gs. User chose to defer this test because Google displayed an unverified-app/authorization warning. Do not ask the user to grant authorization or run it unless they later explicitly choose to resume.
   - Still required: CacheService early-eviction characterization, CAPTCHA issue/verify integration, pagination, moderation, backup/restore, Drive privacy, and MailApp outbox tests.
   - Use only a disposable Apps Script project and synthetic spreadsheet/files. No production project, applicant data, live triggers, or real recipients.

2. Resolve the four open security WARNs or obtain an explicit, safe risk decision.
   - F-1183: Apps Script fetch cannot guarantee connection-time DNS/IP enforcement. A trusted IP-enforcing proxy is the complete mitigation; disabling arbitrary URL fetching is the safe fallback. No proxy is configured; WARN remains.
   - F-1195: current endpoint has a project-wide, non-atomic CacheService hourly counter; browser localStorage limit is bypassable and not security enforcement. No trustworthy visitor identity exists in this request path. Trusted edge/proxy or authenticated identity system is required for true per-reader quota; WARN remains.
   - F-1209: ScriptCache counters and CAPTCHA one-time-use markers may silently reset on early eviction. Durable atomic storage and isolated quota/load/eviction tests are required; WARN remains.
   - F-1210: safe secondary work was moved outside ScriptLock; atomic writes remain serialized. The user-deferred isolated Apps Script concurrency test is outstanding; WARN remains.

3. Disposable Apps Script/admin integration regression.
   - Still required: pagination, stale-response handling, moderation fingerprint behavior, backup preview/restore safeguards, receipt privacy, Drive permissions, and error/retry states using synthetic records in a separate test project/deployment.
   - No production spreadsheet, Drive folder, applicant uploads, live trigger, or real email recipient may be used.

4. Final evidence reconciliation and production-readiness review.
   - Re-run all required workflows after any subsequent commit.
   - Reconcile each finding against actual test evidence; source assertions and harness preparation are not runtime evidence.
   - Keep PR #226 Draft until runtime tests, security WARN decisions, and the separate backup/integration plan are complete.
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
