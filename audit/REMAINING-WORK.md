# Remaining Work — PR #226

Last reconciled: 2026-12-27
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)
Exact head: `95f1314d5d5425089d14551262f1137e5db082d0`

This file lists unfinished work only. Completed CI, desktop/mobile browser audits, whole-sitemap reader checks, and Lighthouse lab reports are recorded below and removed from pending tasks.

## Latest verification on exact current head

- Workflow security policy #275: completed SUCCESS.
- Site safety checks #572: completed SUCCESS. Desktop browser regression, redirect/429 classification, live URL/image/redirect audit, mobile multi-viewport regression, sitemap mobile reader-layout audit, and SEO/security/link-reader report uploads all completed successfully.
- Lighthouse performance audit #357: completed SUCCESS. Homepage, category and four monitored post comparisons completed; 16 mobile/desktop lab reports uploaded as artifact `lighthouse-performance-reports` (artifact ID `17986577859`, expires 2027-01-26).
- Site audit artifacts: `site-link-reader-audit` (ID `17986217412`) and `seo-security-audit-reports` (ID `17986054418`), expire 2027-01-10.
- Homepage main→PR lab comparison: mobile Performance 77→99, TBT 965.5→59.0 ms, LCP 1762.1→1654.6 ms, CLS 0.000→0.000; desktop Performance 100→100, LCP 364.8→373.1 ms, TBT 0→0.
- Category pages: mobile Performance 98–99 remained stable; desktop 100 remained stable. LCP and TBT changes were small mixed variations.
- Four monitored post comparisons: two mobile pages regressed in lab LCP (015e8dc1: 4853→5385 ms, score 81→79; 53cca926: 4240→5140 ms, score 85→80); the other two were effectively stable or slightly improved. Desktop scores stayed 97–100.
- The 16 reports are Lighthouse lab data, not field-user CrUX data. No production field Core Web Vitals conclusion is claimed.
- These successful CI/browser/lab results do not establish Apps Script runtime correctness or production safety.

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

3. **Performance follow-up for two monitored mobile posts.**
   - Investigate the LCP regressions on post IDs `015e8dc1` and `53cca926` using the saved Lighthouse traces/reports.
   - Do not change content or images blindly; identify the actual LCP element and render-blocking cause first. Any optimization must preserve post content and be re-audited on a new head.

4. **Disposable Apps Script/admin integration regression.**
   - Still required: pagination, stale-response handling, moderation fingerprint behavior, backup preview/restore safeguards, receipt privacy, Drive permissions, and error/retry states using synthetic records in a separate test project/deployment.
   - No production spreadsheet, Drive folder, applicant uploads, live trigger, or real email recipient may be used.

5. **Final evidence reconciliation and production-readiness review.**
   - Re-run all required workflows after any subsequent commit.
   - Reconcile each finding against actual test evidence; source assertions and harness preparation are not runtime evidence.
   - Keep PR #226 Draft until runtime tests, security WARN decisions, and the separate backup/integration plan are complete.
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
