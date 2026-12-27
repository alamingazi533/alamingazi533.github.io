# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)

This file lists unfinished work only. Completed source-mapping, isolated sequential CAPTCHA harness, and current-head CI/Lighthouse tasks are not listed as pending.

## Completed verification on current head

Exact head: `aade59a55e11c592269984c07164c96423ee0d77`

- Site safety checks #566: completed SUCCESS.
- Workflow security policy #269: completed SUCCESS.
- Lighthouse performance audit #351: completed SUCCESS; 16 lab reports generated and uploaded as artifact `lighthouse-performance-reports`.
- Homepage local comparison (same Lighthouse settings): mobile Performance 96 → 97; desktop 100 → 100.
- Category pages: mobile scores alerts 98 → 99, monetization 99 → 99, recovery 98 → 98; desktop scores all 100 → 100.
- Four monitored posts: mobile scores 79 → 79, 100 → 99, 99 → 99, 80 → 80; desktop scores 97 → 98, 100 → 100, 100 → 100, 99 → 98.
- The monitored-post sample shows small mixed LCP changes; this is not evidence of a site-wide regression or improvement. Lighthouse is lab data, not field-user CrUX data.
- PageSpeed Insights/CrUX field data was skipped because no `PAGESPEED_INSIGHTS_API_KEY` secret is configured. No key was added.
- Performance workflow success means the audit ran and reports were generated; it does not mean every individual page score improved.

## Remaining tasks

1. **Complete isolated Apps Script runtime tests.**
   - CAPTCHA isolated reset and sequential rolling-window harness: PASS (user-reported Apps Script execution logs recorded in `audit/runtime-evidence/CAPTCHA-LIMITER-SEQUENTIAL-RUNTIME-2026-12-27.md`).
   - One 40-attempt concurrent-batch smoke run was observed, but true overlapping multi-execution contention was NOT tested.
   - Added a disposable 12-trigger ScriptLock contention harness at `security-fixes/ISOLATED-SCRIPTLOCK-CONTENTION-HARNESS.gs` and execution instructions in the runtime test plan. Harness is prepared but NOT executed; it requires the user to run it in a brand-new disposable Apps Script project and provide the sanitized result.
   - Still required: concurrent ScriptLock behavior, CacheService early-eviction characterization, CAPTCHA issue/verify integration, pagination, moderation, backup/restore, Drive privacy, and MailApp outbox tests.
   - Use only a disposable Apps Script project and synthetic spreadsheet/files. No production project, applicant data, live triggers, or real recipients.

2. **Resolve the four open security WARNs or obtain an explicit, safe risk decision.**
   - F-1183: reviewed and documented in F-1264. Current Apps Script fetch cannot guarantee connection-time DNS/IP enforcement. A trusted IP-enforcing proxy is the complete mitigation; disabling arbitrary URL fetching is the safe fallback. No proxy is configured, and the existing feature was not silently disabled. WARN remains.
   - F-1195: reviewed and documented. The current endpoint has a project-wide, non-atomic CacheService hourly counter; the browser's three-per-day localStorage limit is bypassable and not security enforcement. No trustworthy visitor identity exists in this request path. A trusted edge/proxy or authenticated identity system is required for a true per-reader quota; WARN remains.
   - F-1209: reviewed and documented. ScriptCache counters and CAPTCHA one-time-use markers may silently reset on early eviction; lock/fail-closed code cannot detect a missing key caused by eviction. Durable atomic storage and isolated quota/load/eviction tests are required. WARN remains.
   - F-1210: candidate checker retries, scheduled-post snapshots, post-image and post-deletion secondary work, and old-application archive cache/log work now run outside ScriptLock where safe. Atomic post-row writes, trash mutation, and registration upload/append remain serialized. Still required: isolated Apps Script syntax/runtime tests, true overlapping concurrency tests, and assess a staged-upload design before moving Drive writes out of locks. Atomic archive Trash/Main writes remain serialized; only cache/log work was moved out. WARN remains until evidence is recorded.

3. **Run disposable browser/admin regression.**
   - Verify pagination, stale-response handling, moderation, backup preview/restore safeguards, receipt privacy, and error/retry states against a test deployment.

4. **Fresh CI and final evidence reconciliation.**
   - Verify all required workflows on the latest PR head after every audit/documentation/code commit.
   - Reconcile each finding against actual test evidence; source assertions and harness preparation are not runtime evidence.
   - Keep PR #226 Draft until all required validation is complete.

5. **Production-readiness review.**
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
