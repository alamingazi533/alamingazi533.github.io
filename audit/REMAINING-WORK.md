# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: audit/final-remediation-batch-2026-12-27
PR: #226 (Draft; keep unmerged)
Exact head reviewed: b6592aa6216f06c4a86ed324d0b2c520e0b2efd5

This file lists unfinished work only. Completed CI/browser audits, current-head Lighthouse lab audit, and targeted LCP investigation are not listed as pending.

## Latest completed evidence

- On prior exact head 95f1314d5d5425089d14551262f1137e5db082d0: Workflow security policy #275, Site safety checks #572, and Lighthouse audit #357 all completed SUCCESS.
- On exact current head b6592aa6216f06c4a86ed324d0b2c520e0b2efd5:
  - Workflow security policy run 52137778037: SUCCESS.
  - Site safety checks run 52137777851: SUCCESS.
  - Lighthouse performance audit run 52137777958: SUCCESS.
- Current-head Site Safety artifact (17987314112): 439 sitemap URLs checked for mobile layout; horizontal overflow 0, missing H1 0. 855 internal links: broken/unreachable 0, rate-limited 0, redirected 0. 1,534 images: broken/unreachable 0, rate-limited 0, redirects 0. External links: 427 checked, one 429 response (not confirmed broken), redirects 421, loops 0, HTTPS downgrades 0. Reader audit: 414 generated posts/article pages, 341 TOC pages, 2,965 TOC anchors, 414 sharebars, 833 images with alt, 0 without alt. Privacy runtime audit reported 0 failures; five Apps Script calls were blocked before dispatch, so no production Sheets/Apps Script writes occurred. This local audit is not a complete privacy assurance.
- Current-head Lighthouse artifact (17987739019; expires 2027-01-26) contains 16 mobile/desktop lab reports. Homepage main→PR: mobile Performance 72→99, TBT 1400.5→62.5 ms, LCP 1958.9→1652.0 ms, CLS 0.000→0.000; desktop Performance 100→100, LCP 372.6→362.5 ms. Category pages: mobile Performance 99→100 for alerts and monetization, 99→99 for recovery; desktop 100 throughout. Four monitored posts: 015e8dc1 mobile LCP 5392→5391 ms (score 79→79); 09196ce8 849→851 ms (100→99); 26161bc3 816→822 ms (100→100); 53cca926 5583→4239 ms (79→85). These are lab measurements and vary between runs; they are not CrUX field-user data.
- Targeted LCP investigation completed using saved Lighthouse JSON/trace evidence and exact generated HTML:
  - Both previously flagged pages already have the article hero image preloaded in the document head, fetchpriority=high, eager loading (no lazy loading), responsive srcset, intrinsic width/height, and preconnect to lh3.googleusercontent.com.
  - Post 015e8dc1 image delivery audit estimated about 106 KiB savings through stronger compression/responsive sizing. The current selected 720px variant is only modestly wider than its rendered CSS width at the tested device scale; changing to a smaller source could reduce high-DPI sharpness. No automatic recompression/replacement was made.
  - Post 53cca926 uses a tall 720×1600 hero image rendered about 380×844 CSS pixels on mobile; Lighthouse did not report an image-delivery savings opportunity.
  - The comparison traces show the same LCP image and discovery hints on main and PR. No safe deterministic code-only fix was identified. No blind content/image edits were made.
- Earlier prior-head Site Safety and Lighthouse artifacts are retained in the GitHub Actions run history. All Lighthouse results are lab data, not field-user CrUX data; they do not establish Apps Script runtime correctness or production safety.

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
