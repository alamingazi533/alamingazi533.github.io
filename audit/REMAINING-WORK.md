# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)
Exact head: `b9aadd2dd8c45289ddadeeadcbe132c610495f92`

This file lists unfinished work only. Completed source-mapping and isolated sequential CAPTCHA harness are not listed as pending.

## Latest verification on current head

- Workflow security policy #274: completed SUCCESS.
- Site safety checks #571: in progress. Steps 1–24 completed successfully, including static/security/SEO/receipt checks, Playwright Chromium setup, third-party privacy/network evidence, desktop homepage/category/post/search/interaction regression, and redirect/429 handling. Batch live URL/image/redirect audit is in progress; mobile and report-upload steps remain.
- Lighthouse performance audit #356: in progress. Homepage comparison and category-page comparison completed successfully; four monitored post LCP comparison is in progress; mobile/desktop audit and report upload remain.
- These results do not establish Apps Script runtime correctness, production safety, or field-user Core Web Vitals.

## Remaining tasks

1. **Complete isolated Apps Script runtime tests.**
   - CAPTCHA isolated reset and sequential rolling-window harness: PASS (user-reported Apps Script execution logs recorded in `audit/runtime-evidence/CAPTCHA-LIMITER-SEQUENTIAL-RUNTIME-2026-12-27.md`).
   - One 40-attempt concurrent-batch smoke run was observed, but true overlapping multi-execution contention was NOT tested.
   - Disposable 12-trigger ScriptLock contention harness is prepared at `security-fixes/ISOLATED-SCRIPTLOCK-CONTENTION-HARNESS.gs`; NOT executed. User must run it in a brand-new disposable Apps Script project and provide sanitized result.
   - Still required: concurrent ScriptLock behavior, CacheService early-eviction characterization, CAPTCHA issue/verify integration, pagination, moderation, backup/restore, Drive privacy, and MailApp outbox tests.
   - Use only a disposable Apps Script project and synthetic spreadsheet/files. No production project, applicant data, live triggers, or real recipients.

2. **Resolve the four open security WARNs or obtain an explicit, safe risk decision.**
   - F-1183: Apps Script fetch cannot guarantee connection-time DNS/IP enforcement. A trusted IP-enforcing proxy is the complete mitigation; disabling arbitrary URL fetching is the safe fallback. No proxy is configured; WARN remains.
   - F-1195: current endpoint has a project-wide, non-atomic CacheService hourly counter; browser localStorage limit is bypassable and not security enforcement. No trustworthy visitor identity exists in this request path. Trusted edge/proxy or authenticated identity system is required for true per-reader quota; WARN remains.
   - F-1209: ScriptCache counters and CAPTCHA one-time-use markers may silently reset on early eviction. Durable atomic storage and isolated quota/load/eviction tests are required; WARN remains.
   - F-1210: safe secondary work was moved outside ScriptLock; atomic writes remain serialized. Isolated Apps Script runtime and true overlapping concurrency evidence are still required; WARN remains.

3. **Finish disposable browser/admin regression.**
   - Desktop browser regression and redirect/429 classification: completed on current Site safety run.
   - Live internal/external URL, image and redirect batch audit: in progress.
   - Mobile multi-viewport and sitemap reader-layout checks, then report uploads: pending.
   - Separate disposable admin/test-deployment checks still required for pagination, stale responses, moderation, backup preview/restore safeguards, receipt privacy, and error/retry states.

4. **Final evidence reconciliation after further changes.**
   - Re-run all required workflows after any subsequent commit.
   - Reconcile each finding against actual test evidence; source assertions and harness preparation are not runtime evidence.
   - Keep PR #226 Draft until all required validation is complete.

5. **Production-readiness review.**
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
