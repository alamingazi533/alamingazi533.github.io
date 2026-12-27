# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: audit/final-remediation-batch-2026-12-27
PR: #226 (Draft; keep unmerged)
Exact head before this documentation-only reconciliation: b40592bca8080634858a5a67c2e55ec195fe89f3

This file lists unfinished work only. Completed CI/browser audits, Lighthouse lab reports, and the targeted LCP investigation are not listed as pending.

## Latest completed evidence

- On prior exact head 95f1314d5d5425089d14551262f1137e5db082d0: Workflow security policy #275, Site safety checks #572, and Lighthouse audit #357 all completed SUCCESS.
- Site safety included desktop/mobile browser regression, live URL/image/redirect audit, sitemap mobile reader-layout audit, and SEO/security/link-reader report uploads.
- Lighthouse #357 generated 16 mobile/desktop lab reports (artifact lighthouse-performance-reports, ID 17986577859; expires 2027-01-26). Site audit artifacts: site-link-reader-audit ID 17986217412 and seo-security-audit-reports ID 17986054418 (expire 2027-01-10).
- Homepage main→PR lab comparison: mobile Performance 77→99, TBT 965.5→59.0 ms, LCP 1762.1→1654.6 ms, CLS 0.000→0.000; desktop Performance 100→100, LCP 364.8→373.1 ms, TBT 0→0.
- Category pages: mobile Performance 98–99 remained stable; desktop 100 remained stable.
- Four monitored post comparisons: mobile LCP changes were mixed; two slower results were observed (015e8dc1: 4853→5385 ms, score 81→79; 53cca926: 4240→5140 ms, score 85→80). Other two posts were stable or slightly improved. Desktop scores stayed 97–100.
- Targeted LCP investigation completed using saved Lighthouse JSON/trace evidence and exact generated HTML:
  - Both affected pages already have the article hero image preloaded in the document head, fetchpriority=high, eager loading (no lazy loading), responsive srcset, intrinsic width/height, and a preconnect to lh3.googleusercontent.com.
  - The LCP element is the hero image on both pages. No missing preload/fetch-priority/discovery hint was found.
  - Post 015e8dc1 image delivery audit estimated about 106 KiB savings through stronger compression/responsive sizing. The current selected 720px variant is only modestly wider than its rendered CSS width at the tested device scale; changing to a smaller source could reduce high-DPI sharpness. The image is user content, so no automatic recompression/replacement was made.
  - Post 53cca926 uses a tall 720×1600 hero image rendered about 380×844 CSS pixels on mobile; Lighthouse did not report an image-delivery savings opportunity for it.
  - Both comparison runs show the same image/LCP element and all discovery hints present on main and PR. The measured LCP delta is not evidence that this PR introduced a code regression. Resource and render timing varied between lab runs; the trace does not identify a safe, deterministic code-only fix.
  - Decision: no blind content/image edits. LCP investigation is complete; optional image optimization requires a separately reviewed, reversible derivative and visual/content verification.
- These are Lighthouse lab data, not field-user CrUX data. They do not establish Apps Script runtime correctness or production safety.
- On current head b40592bca8080634858a5a67c2e55ec195fe89f3, security policy #276 passed; Site safety #573 and Lighthouse #358 were still in progress at last check. Recheck these exact-head runs before claiming completion.

## Remaining tasks

1. Complete isolated Apps Script runtime tests.
   - CAPTCHA isolated reset and sequential rolling-window harness: PASS (user-reported logs recorded in audit/runtime-evidence/CAPTCHA-LIMITER-SEQUENTIAL-RUNTIME-2026-12-27.md).
   - One 40-attempt concurrent-batch smoke run was observed, but true overlapping multi-execution contention was NOT tested.
   - Disposable 12-trigger ScriptLock contention harness is prepared at security-fixes/ISOLATED-SCRIPTLOCK-CONTENTION-HARNESS.gs; NOT executed. User must run it in a brand-new disposable Apps Script project and provide sanitized result.
   - Still required: concurrent ScriptLock behavior, CacheService early-eviction characterization, CAPTCHA issue/verify integration, pagination, moderation, backup/restore, Drive privacy, and MailApp outbox tests.
   - Use only a disposable Apps Script project and synthetic spreadsheet/files. No production project, applicant data, live triggers, or real recipients.

2. Resolve the four open security WARNs or obtain an explicit, safe risk decision.
   - F-1183: Apps Script fetch cannot guarantee connection-time DNS/IP enforcement. A trusted IP-enforcing proxy is the complete mitigation; disabling arbitrary URL fetching is the safe fallback. No proxy is configured; WARN remains.
   - F-1195: current endpoint has a project-wide, non-atomic CacheService hourly counter; browser localStorage limit is bypassable and not security enforcement. No trustworthy visitor identity exists in this request path. Trusted edge/proxy or authenticated identity system is required for true per-reader quota; WARN remains.
   - F-1209: ScriptCache counters and CAPTCHA one-time-use markers may silently reset on early eviction. Durable atomic storage and isolated quota/load/eviction tests are required; WARN remains.
   - F-1210: safe secondary work was moved outside ScriptLock; atomic writes remain serialized. Isolated Apps Script runtime and true overlapping concurrency evidence are still required; WARN remains.

3. Disposable Apps Script/admin integration regression.
   - Still required: pagination, stale-response handling, moderation fingerprint behavior, backup preview/restore safeguards, receipt privacy, Drive permissions, and error/retry states using synthetic records in a separate test project/deployment.
   - No production spreadsheet, Drive folder, applicant uploads, live trigger, or real email recipient may be used.

4. Final evidence reconciliation and production-readiness review.
   - Re-run all required workflows after any subsequent commit.
   - Reconcile each finding against actual test evidence; source assertions and harness preparation are not runtime evidence.
   - Keep PR #226 Draft until runtime tests, security WARN decisions, and the separate backup/integration plan are complete.
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
