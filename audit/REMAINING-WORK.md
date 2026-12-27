# Remaining Work — PR #226

Last reconciled: 2026-12-27 (current-head CI refreshed)
Branch: `audit/final-remediation-batch-2026-12-27`
PR: #226 (Draft; keep unmerged)

This file contains only unfinished work. When an item is fully completed and its evidence is recorded, remove it from this list rather than retaining it as a completed checkbox.

## Remaining tasks

1. **Complete the 92-finding assertion crosswalk.**
   - Expanded crosswalk committed: 88 PASS findings directly mapped; 4 require a direct source assertion or an explicit alternate-evidence record in `scripts/security-regression-audit.py`.
   - Added 40 targeted source checks across four batches covering subscription confirmation, application history, blocklist, archive safety, index checking, search-report bounds, restore collision handling, backup preview/integrity/staging, status notes, link-check limits, Drive privacy outcomes, visit tracking/analytics/duration, upload validation, CAPTCHA reservation, follow-up date validation, weekly digest/report, and application-source analytics.
   - The current candidate has 95 expected executed checks (90 literal calls plus five expanded escaped-HTML checks). Current-head Site Safety passed on `9cf6ec320a35fc8bcd2ad145640de0d3bb770b12` (run `52086325332`), confirming the regression audit passed at that head. The earlier 68/75 and 75/82 results are historical only.
   - Keep this task open until the remaining 4 source-mapping gaps and 5 evidence-only items are explicitly reconciled against the 92-row matrix; static assertions are not runtime evidence.

2. **Run isolated Apps Script runtime tests.**
   - Prepared the execution matrix and isolation safeguards in `security-fixes/ISOLATED-APPS-SCRIPT-RUNTIME-TEST-PLAN.md`; this is preparation only, not runtime evidence.
   - Use a disposable Apps Script project and synthetic spreadsheet only.
   - Cover CAPTCHA issuance/verification, CacheService behavior, ScriptLock contention, pagination, moderation, backup/restore, Drive privacy outcomes, and MailApp retry/deduplication.
   - No production project, production spreadsheet, applicant data, live triggers, or real recipients.

3. **Complete the four open security findings or document a safe accepted-risk decision.**
   - F-1183: DNS/private-IP SSRF boundary in the link checker.
   - F-1195: reader-question quota has no trustworthy per-visitor identity.
   - F-1209: CacheService eviction can reset temporary rate-limit state.
   - F-1210: project-wide ScriptLock contention and missing load/runtime evidence.

4. **Run disposable browser/admin regression.**
   - Verify pagination, stale-response handling, moderation, backup preview/restore safeguards, receipt privacy, and error/retry states against a test deployment.

5. **Final evidence reconciliation and production-readiness review.**
   - Reconcile every finding against actual test evidence.
   - Keep PR #226 Draft until all required validation is complete.
   - Any production merge/deployment requires a separate final safety review; preserve live applications, posts, and backups.
